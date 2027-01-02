import {
  ACTIVE_RATIO,
  activeGroups,
  Battery,
  Bulb,
  cellThroughput,
  complexity,
  findWheatstone,
  junctionCount,
  loopCount,
  Resistor,
  structureGrade,
  WireFlow,
  type Circuit,
  type Edge,
  type PartSpec,
  type Side,
  type SimEvent,
  type StructureGrade,
  type WheatstoneMatch,
  type WireFlowResult,
} from '../../sim';
import type { BoardResult, BoardState, Cell, Ink } from '../board';
import type { Command } from '../commands';
import type { BeltItem } from '../conveyor';
import { HandRules, type ExplodeReason } from '../hands';
import type { Rng } from '../rng';
import { toPartSpec, type PartDef } from '../stage';
import { TICK_HZ } from '../ticker';
import { bossConfig, bossRecipe, type BossDef, type BossStep } from './boss';
import { levelRow, type ArcadeConfig, type ArcadeLevel } from './config';
import { check, closeOrder, measure, openOrder, Placer, probePort, type Order } from './orders';
import { pickRecipe, weighted, type Recipe } from './recipes';
import { clearScore, isHigh, POINTS, type ClearScore } from './score';
import { SupplyConveyor } from './supply';

const WHEATSTONE_BONUS = 1500;
/** 목표에서 이만큼 안이면 PERFECT */
const PERFECT = 0.005;
/** 이만큼 남았을 때 놓으면 QUICK PLACE */
const QUICK = 0.7;
const ORDER_KINDS_EXACT = ['resistance', 'voltage', 'current'];
/** 보스: 사건마다 오르는 과부하 게이지 */
const BOSS_OVERLOAD = { fuse: 0.35, burnout: 0.25, bulb: 0.25, short: 0.4, missed: 0.2 } as const;
/** 보스: 단락된 전지가 되살아나는 시간 s */
const BOSS_REVIVE = 3;

export type ArcadeOverCause = 'fuse' | 'burnout' | 'bulb' | 'short';
export type TileKind = 'bonus' | 'forbidden' | 'hot';

/** 특수 칸(spec 4.1a). warn 동안은 예고만 한다 */
export interface Tile {
  id: number;
  kind: TileKind;
  cell: Cell;
  warn: number;
  left: number;
  total: number;
}

export interface PowerPort {
  id: string;
  emf: number;
  cell: Cell;
}

/** 클리어로 사라진 것들 */
export interface ClearedCircuit {
  orders: Order[];
  parts: PartSpec[];
  wires: { x: number; y: number; sides: Side[] }[];
  /** 충전된 전원 단자 */
  batteries: string[];
  bonus: Cell | null;
  wheatstone: WheatstoneMatch | null;
  score: ClearScore;
}

export type ArcadeEvent =
  | { type: 'arrive'; item: BeltItem }
  | { type: 'explode'; item: BeltItem; reason: ExplodeReason }
  | { type: 'discard'; id: string }
  | { type: 'quick'; cell: Cell }
  | { type: 'order'; order: Order }
  | { type: 'missed'; order: Order }
  | { type: 'clear'; clear: ClearedCircuit }
  | { type: 'power'; port: PowerPort; state: 'on' | 'dead' }
  | { type: 'tile'; tile: Tile; state: 'warn' | 'on' | 'off' }
  | { type: 'level'; level: number }
  | { type: 'blackout'; on: boolean }
  | { type: 'overload'; cause: keyof typeof BOSS_OVERLOAD; gauge: number }
  /** 보스: 단자를 꽂을 자리가 없어 남은 소자와 도선을 치웠다 */
  | { type: 'swept' }
  | { type: 'win'; result: BossResult }
  | { type: 'over'; cause: ArcadeOverCause };

export interface BossResult {
  time: number;
  stars: 1 | 2 | 3;
  /** 회로 점수 합계, 남은 시간, 게이지 */
  circuits: number;
  timeBonus: number;
  gaugeBonus: number;
  total: number;
}

const ticks = (s: number) => Math.round(s * TICK_HZ);
const no = (reason: 'not_allowed' | 'not_playing' | 'no_slots' | 'empty_hand') =>
  ({ ok: false, reason }) as const;

/**
 * 아케이드 규칙(spec 4). 한 번 터지면 끝난다.
 * 세션이 틱마다 prepare(판을 바꾼다) → 입력 → 회로 → tick(잰다)의 순서로 부른다.
 */
export class ArcadeRules extends HandRules<ArcadeEvent> {
  status: 'playing' | 'cleared' | 'over' = 'playing';
  /** 과부하 게이지 0..1. 보스에서만 쓴다(아케이드는 한 번에 끝난다) */
  gauge = 0;
  explosions = 0;
  /** 보스의 지금 단계(0부터) */
  step = 0;
  readonly config: ArcadeConfig;
  readonly conveyor: SupplyConveyor;
  score = 0;
  level = 1;
  clears = 0;
  /** 가장 컸던 콤보 배율 */
  bestTimes = 1;
  biggest = 0;
  cause: ArcadeOverCause | null = null;
  /** 남은 용량(소수점 아래는 충전 중인 칸) */
  slots: number;
  orders: Order[] = [];
  tiles: Tile[] = [];
  powers: PowerPort[] = [];
  /** 연속 클리어 수와 다음 클리어까지 남은 틱 */
  streak = 0;
  comboLeft = 0;
  /** 직전 클리어가 고급 회로였다(다음도 고급이면 B2B) */
  chain = false;
  blackout = false;
  private now = 0;
  private seq = 0;
  private readonly orderRng: Rng;
  private readonly supplyRng: Rng;
  private readonly tileRng: Rng;
  private readonly placer: Placer;
  /** 다음에 할 일들의 틱 */
  private nextOrder = 0;
  private nextTile: number;
  private blackoutAt: number;
  private readonly respawns: { at: number; emf: number }[] = [];
  private cleared: ClearedCircuit | null = null;
  private dead: string[] = [];
  private measured = -1;
  private hotPart: string | null = null;
  private readonly revive = new Map<string, number>();
  private broken: Order[] = [];
  /** 보스: 이 단계에서 아직 꽂지 못한 주문 */
  private waiting: Recipe[] = [];

  constructor(
    config: ArcadeConfig,
    rng: Rng,
    private readonly board: BoardState,
    private readonly ink: Ink,
    /** 검토용: 이 레벨부터 시작한다 */
    private readonly from = 1,
    readonly boss: BossDef | null = null,
  ) {
    super();
    this.config = config = boss ? bossConfig(config, boss) : config;
    this.orderRng = rng.fork();
    this.supplyRng = rng.fork();
    this.tileRng = rng.fork();
    this.slots = config.slots.max;
    this.level = from;
    this.placer = new Placer(board, this.orderRng, (x, y) => this.tileAt(x, y) !== undefined);
    const row = this.row;
    this.conveyor = new SupplyConveyor(() => this.supply(), ticks(row.interval), ticks(row.fuse));
    // 특수 칸과 정전이 나오는 레벨이 되는 때
    const at = (level: number) => ticks(config.levelSeconds * Math.max(0, level - from));
    this.nextTile = at(config.tiles.bonus.level);
    this.blackoutAt = at(config.blackout.level) + this.gap();
    this.waiting = (boss?.steps[0]?.orders ?? []).map(bossRecipe);
    // 3·2·1을 세는 동안 첫 주문을 읽을 수 있게 미리 놓는다.
    this.addPower(boss ? boss.steps[0]!.emf : this.orderRng.pick(config.battery.emf));
    this.addOrders();
  }

  get row(): ArcadeLevel {
    return levelRow(this.config, this.level);
  }

  /** 보스의 지금 단계 */
  private get bossStep(): BossStep | null {
    return this.boss?.steps[this.step] ?? null;
  }

  get seconds(): number {
    return this.now / TICK_HZ;
  }

  override get canEdit(): boolean {
    return !!this.boss || this.slots >= 1;
  }

  /** 다음 클리어에 붙을 콤보 배율 */
  get comboTimes(): number {
    const { step, max } = this.config.combo;
    return Math.min(max, 1 + step * this.streak);
  }

  tileAt(x: number, y: number): Tile | undefined {
    return this.tiles.find((t) => t.cell[0] === x && t.cell[1] === y);
  }

  /** 가장 급한 것이 터지기까지 얼마나 가까운가 0..1 (화면의 과부하 게이지) */
  danger(circuit: Circuit): number {
    if (this.boss) return this.gauge;
    if (this.status === 'over') return 1;
    let d = 0;
    const items = this.held ? [this.held.item, ...this.conveyor.belt] : this.conveyor.belt;
    for (const i of items) d = Math.max(d, 1 - i.fuseLeft / i.fuseTotal / 0.4);
    for (const el of circuit.elements) {
      if (el instanceof Resistor) d = Math.max(d, (el.heat - 0.5) * 2);
      else if (el instanceof Battery) d = Math.max(d, el.overTime / 2);
      else if (el instanceof Bulb) d = Math.max(d, (el.brightness - 1.1) * 2.5);
    }
    return Math.min(1, d);
  }

  apply(cmd: Command): BoardResult<unknown> | null {
    if (this.status !== 'playing') return no('not_playing');
    const { held } = this;
    const hand = this.applyHand(cmd, this.board);
    if (hand) {
      if (cmd.type === 'put' && hand.ok && held) {
        if (held.item.fuseLeft >= QUICK * held.item.fuseTotal) {
          this.score += POINTS.quick;
          this.out.push({ type: 'quick', cell: cmd.cell });
        }
      }
      return hand;
    }
    switch (cmd.type) {
      case 'wire':
      case 'unwire':
      case 'erase':
      case 'toggle':
      case 'rheostat':
        return null;
      case 'discard': {
        if (!held) return no('empty_hand');
        if (!this.canEdit) return no('no_slots');
        this.held = null;
        this.discard(held.item.id);
        return { ok: true, value: undefined };
      }
      case 'remove': {
        if (!this.canEdit) return no('no_slots');
        const r = this.board.remove(cmd.id);
        // 타 버린 소자를 치우는 것은 버리기로 치지 않는다.
        if (r.ok && !this.burnt.delete(cmd.id)) this.discard(cmd.id);
        return r;
      }
      case 'move': {
        if (this.isBurnt(cmd.id)) return no('not_allowed');
        const before = this.board.version;
        if (!this.canEdit) return no('no_slots');
        const r = this.board.move(cmd.id, cmd.cell[0], cmd.cell[1], cmd.orient);
        if (r.ok && this.board.version !== before) this.spend();
        return r;
      }
      default:
        return no('not_allowed');
    }
  }

  private spend(): void {
    if (!this.boss) this.slots--;
  }

  private discard(id: string): void {
    this.spend();
    this.out.push({ type: 'discard', id });
  }

  private end(cause: ArcadeOverCause): void {
    if (this.status === 'over') return;
    this.status = 'over';
    this.cause = cause;
    this.out.push({ type: 'over', cause });
  }

  /** 무엇인가 터졌다. 아케이드는 끝나고, 보스는 게이지가 오른다 */
  private blow(cause: ArcadeOverCause | 'missed'): void {
    if (this.status !== 'playing') return;
    if (!this.boss) {
      if (cause !== 'missed') this.end(cause);
      return;
    }
    if (cause !== 'missed') this.explosions++;
    this.gauge = Math.min(1, this.gauge + BOSS_OVERLOAD[cause]);
    this.out.push({ type: 'overload', cause, gauge: this.gauge });
    if (this.gauge >= 1 - 1e-9) this.end(cause === 'missed' ? 'fuse' : cause);
  }

  onSimEvent(e: SimEvent): void {
    this.blow(e.kind === 'battery' ? 'short' : e.kind === 'bulb' ? 'bulb' : 'burnout');
    if (!this.boss) return;
    if (e.kind === 'battery') {
      this.revive.set(e.id, this.now + ticks(BOSS_REVIVE));
      return;
    }
    // 주문에 꽂힌 전구가 끊어지면 그 주문을 새로 꽂는다.
    const order = this.orders.find((o) => o.target === e.id);
    if (order) this.broken.push(order);
    else this.burnt.add(e.id);
  }

  // ── 틱 앞: 판을 바꾸는 일 ─────────────────────────────

  prepare(tick: number, circuit: Circuit): void {
    this.now = tick;
    this.sweepCleared(circuit);
    if (this.status !== 'playing') return;
    for (const [id, at] of [...this.revive]) {
      if (tick < at) continue;
      this.revive.delete(id);
      circuit.revive(id);
    }
    for (const o of this.broken.splice(0)) this.retry(o);
    for (const id of this.dead) this.killPower(id);
    this.dead = [];
    const level = this.from + Math.floor(this.seconds / this.config.levelSeconds);
    if (level !== this.level) {
      this.level = level;
      this.conveyor.intervalTicks = ticks(this.row.interval);
      this.conveyor.fuseTicks = ticks(this.row.fuse);
      this.out.push({ type: 'level', level });
    }
    for (const o of [...this.orders]) {
      // 다 맞춘 회로는 마감이 되어도 클리어까지 기다려 준다.
      if (--o.left > 0 || o.met) continue;
      this.streak = 0;
      this.comboLeft = 0;
      // 보스의 주문은 자리에 그대로 두고 시간만 다시 센다. 뽑았다 꽂으면 짓던 회로를 버리게 된다.
      if (this.boss) o.left = o.total;
      else this.retry(o);
      this.blow('missed');
      this.out.push({ type: 'missed', order: o });
    }
    this.updatePower();
    if (tick >= this.nextOrder) this.addOrders();
    this.updateTiles();
    this.updateBlackout();
    this.conveyor.decide();
  }

  /** 주문을 거둔다. 보스에서는 같은 주문을 잠시 뒤 다시 꽂는다 */
  private retry(o: Order): void {
    const i = this.orders.indexOf(o);
    if (i < 0) return;
    this.orders.splice(i, 1);
    closeOrder(o, this.board);
    if (this.boss) this.waiting.push(o);
    this.nextOrder = this.now + ticks(this.config.gap);
  }

  /** 보스: 단자를 꽂을 자리가 없으면 남은 소자와 도선을 치운다. 주문 없이 멈추는 일을 막는다 */
  private makeRoom(): void {
    const { board } = this;
    for (const { spec, fixed } of [...board.partList]) {
      if (fixed) continue;
      board.detach(spec.id);
      this.burnt.delete(spec.id);
    }
    for (let y = 0; y < board.height; y++) {
      for (let x = 0; x < board.width; x++) board.eraseCell(x, y);
    }
    this.out.push({ type: 'swept' });
  }

  private updatePower(): void {
    const i = this.respawns.findIndex((r) => this.now >= r.at);
    if (i >= 0) {
      const emf = this.bossStep?.emf ?? this.respawns[i]!.emf;
      if (this.addPower(emf)) this.respawns.splice(i, 1);
      else if (this.boss) this.makeRoom();
    }
    const want = this.level >= this.config.battery.second ? 2 : 1;
    if (!this.boss && this.powers.length + this.respawns.length < want && this.now % 30 === 0) {
      const used = this.powers.map((p) => p.emf);
      this.addPower(this.orderRng.pick(this.config.battery.emf.filter((v) => !used.includes(v))));
    }
  }

  private addPower(emf: number): boolean {
    const cell = this.placer.port();
    if (!cell) return false;
    const { r, capacity } = this.config.battery;
    const port: PowerPort = { id: `B${++this.seq}`, emf, cell };
    // 단자 그림의 +극이 오른쪽이라 뒤집어 놓는다.
    const def: PartDef = { type: 'battery', V: emf, r, capacity };
    this.board.place(toPartSpec(def, port.id, cell[0], cell[1], 180), true);
    this.powers.push(port);
    this.out.push({ type: 'power', port, state: 'on' });
    return true;
  }

  /** 다 닳은 단자는 꺼지고, 잠시 뒤 다른 자리에 새로 생긴다(폭발이 아니다) */
  private killPower(id: string): void {
    const port = this.powers.find((p) => p.id === id);
    if (!port) return;
    this.powers.splice(this.powers.indexOf(port), 1);
    this.board.detach(id);
    // 걸린 주문을 여전히 풀 수 있게 같은 전압으로 다시 준다.
    const at = this.now + ticks(this.config.battery.respawn);
    this.respawns.push({ at, emf: port.emf });
    this.out.push({ type: 'power', port, state: 'dead' });
  }

  /** 보스: 단계의 전압이 다르면 전원 단자를 바꾸고, 주문을 모두 꽂는다 */
  private addBossOrders(step: BossStep): void {
    this.nextOrder = this.now + 15;
    const port = this.powers[0];
    if (port && port.emf !== step.emf) {
      this.powers.splice(0, 1);
      this.board.detach(port.id);
      this.out.push({ type: 'power', port, state: 'dead' });
      this.nextOrder = this.now + ticks(1.2);
      return;
    }
    if (!port) {
      // 다 닳은 단자는 updatePower가 다시 꽂는다.
      if (this.respawns.length) return;
      if (!this.addPower(step.emf)) {
        this.makeRoom();
        return;
      }
    }
    const left: Recipe[] = [];
    for (const { recipe, kind, grade, goal, needs } of this.waiting) {
      const r = { recipe, kind, grade, goal, needs };
      const order = openOrder(
        ++this.seq,
        r,
        ticks(this.row.deadline),
        this.board,
        this.placer,
        this.plugged,
      );
      if (!order) left.push(r);
      else {
        this.orders.push(order);
        this.out.push({ type: 'order', order });
      }
    }
    this.waiting = left;
    if (left.length) this.makeRoom();
    if (!!step.dark !== this.blackout) {
      this.blackout = !!step.dark;
      this.out.push({ type: 'blackout', on: this.blackout });
    }
  }

  private get plugged(): boolean {
    return this.orders.some((o) => o.target !== null);
  }

  private addOrders(): void {
    if (this.bossStep) {
      if (this.waiting.length) this.addBossOrders(this.bossStep);
      return;
    }
    const { row, config } = this;
    if (this.orders.length >= (row.count ?? 1) || !this.powers.length) return;
    const kind = weighted(row.orders, this.orderRng);
    const { emf } = this.orderRng.pick(this.powers);
    const recipe = pickRecipe(config, kind, emf, this.orderRng);
    const order = openOrder(
      ++this.seq,
      recipe,
      ticks(row.deadline),
      this.board,
      this.placer,
      this.plugged,
    );
    // 자리가 없으면 조금 뒤에 다시 찾는다.
    this.nextOrder = this.now + 30;
    if (!order) return;
    this.orders.push(order);
    this.out.push({ type: 'order', order });
  }

  /** 벨트에 올릴 소자: 주문에 필요한데 아직 없는 저항을 더 자주 준다 */
  private supply(): PartDef {
    const { supply, resistors } = this.config;
    const rng = this.supplyRng;
    const resistor = (R: number): PartDef => ({ type: 'resistor', R, P: resistors.P });
    const missing = this.missing();
    if (missing.length && rng.float() < supply.needed) return resistor(rng.pick(missing));
    const { needed: _, ...kinds } = supply;
    switch (weighted(kinds, rng)) {
      case 'bulb':
        return { type: 'bulb', R: 12, P: 3 };
      case 'ammeter':
        return { type: 'ammeter' };
      case 'rheostat':
        return { type: 'rheostat', R: 50, Rmax: 100, P: resistors.P };
      case 'switch':
        return { type: 'switch' };
      default:
        return resistor(rng.pick(resistors.values));
    }
  }

  private missing(): number[] {
    const have: number[] = this.board.partList.flatMap(({ spec }) =>
      spec.kind === 'resistor' ? [spec.ohms] : [],
    );
    const items = this.held ? [this.held.item, ...this.conveyor.belt] : this.conveyor.belt;
    for (const { def } of items) if (def.type === 'resistor') have.push(def.R!);
    const out: number[] = [];
    for (const r of this.orders.flatMap((o) => o.needs)) {
      const i = have.indexOf(r);
      if (i >= 0) have.splice(i, 1);
      else out.push(r);
    }
    return out;
  }

  // ── 특수 칸과 정전 ────────────────────────────────────

  private gap(): number {
    const [min, max] = this.config.blackout.every as [number, number];
    return ticks(this.tileRng.range(min, max));
  }

  private updateBlackout(): void {
    if (this.boss || this.now < this.blackoutAt) return;
    this.blackout = !this.blackout;
    this.blackoutAt = this.now + (this.blackout ? ticks(this.config.blackout.seconds) : this.gap());
    this.out.push({ type: 'blackout', on: this.blackout });
  }

  private updateTiles(): void {
    const { board } = this;
    for (const t of [...this.tiles]) {
      const [x, y] = t.cell;
      if (t.warn > 0) {
        if (--t.warn > 0) continue;
        // 예고하는 사이에 무엇인가 놓이면 생기지 않는다(과열은 거꾸로 저항이 있어야 한다).
        const ok = t.kind === 'hot' ? this.resistorAt(t.cell) !== null : board.isEmpty(x, y);
        if (!ok) this.dropTile(t);
        else {
          if (t.kind === 'forbidden') board.block(x, y);
          this.out.push({ type: 'tile', tile: t, state: 'on' });
        }
      } else if (--t.left <= 0) this.dropTile(t);
    }
    if (this.now < this.nextTile) return;
    const { tiles } = this.config;
    this.nextTile = this.now + ticks(tiles.every * (0.6 + 0.8 * this.tileRng.float()));
    const kinds = (['bonus', 'forbidden', 'hot'] as const).filter(
      (k) =>
        this.level >= tiles[k].level &&
        this.tiles.filter((t) => t.kind === k).length < tiles[k].max,
    );
    if (!kinds.length) return;
    const kind = this.tileRng.pick(kinds);
    const cell = kind === 'hot' ? this.hotCell() : this.emptyCell();
    if (!cell) return;
    const total = ticks(tiles.life);
    const tile: Tile = { id: ++this.seq, kind, cell, warn: ticks(tiles.warn), left: total, total };
    this.tiles.push(tile);
    this.out.push({ type: 'tile', tile, state: 'warn' });
  }

  private dropTile(t: Tile): void {
    this.tiles.splice(this.tiles.indexOf(t), 1);
    if (t.kind === 'forbidden' && t.warn <= 0) this.board.unblock(...t.cell);
    this.out.push({ type: 'tile', tile: t, state: 'off' });
  }

  private resistorAt([x, y]: Cell): string | null {
    const spec = this.board.partAtCell(x, y)?.spec;
    return spec?.kind === 'resistor' || spec?.kind === 'rheostat' ? spec.id : null;
  }

  /** 전류가 흐르는 저항을 먼저 고르고, 없으면 아무 저항 */
  private hotCell(): Cell | null {
    const all = this.board.partList
      .map(({ spec }): Cell => [spec.x, spec.y])
      .filter((c) => this.resistorAt(c) && !this.tileAt(...c));
    const live = all.filter((c) => this.live.has(this.resistorAt(c)!));
    const from = live.length ? live : all;
    return from.length ? this.tileRng.pick(from) : null;
  }

  /** 단자의 앞을 막지 않는 빈 칸 */
  private emptyCell(): Cell | null {
    const { board } = this;
    const ports: Cell[] = [
      ...this.powers.map((p) => p.cell),
      ...this.orders.flatMap((o) => o.cells),
    ];
    const cells: Cell[] = [];
    for (let y = 0; y < board.height; y++) {
      for (let x = 0; x < board.width; x++) {
        if (!board.isEmpty(x, y) || this.tileAt(x, y)) continue;
        if (ports.every(([a, b]) => Math.abs(a - x) + Math.abs(b - y) > 1)) cells.push([x, y]);
      }
    }
    return cells.length ? this.tileRng.pick(cells) : null;
  }

  /** 과열 칸 위 저항은 두 배로 뜨거워진다 */
  private heat(circuit: Circuit): void {
    const tile = this.tiles.find((t) => t.kind === 'hot' && t.warn <= 0);
    const id = tile ? this.resistorAt(tile.cell) : null;
    if (this.hotPart && this.hotPart !== id) circuit.setHeatMultiplier(this.hotPart, 1);
    if (id) circuit.setHeatMultiplier(id, 2);
    this.hotPart = id;
  }

  // ── 틱 뒤: 회로를 재고 클리어를 정한다 ────────────────

  /** 전류가 흐르는 소자(과열 칸이 고를 저항) */
  private live = new Set<string>();

  tick(circuit: Circuit, wireFlow: () => WireFlowResult): void {
    if (this.status !== 'playing') return;
    const { slots } = this.config;
    if (!this.boss) this.slots = Math.min(slots.max, this.slots + 1 / ticks(slots.recharge));
    if (this.comboLeft > 0 && --this.comboLeft === 0) this.streak = 0;

    const ct = this.conveyor.tick();
    if (ct.arrived) this.out.push({ type: 'arrive', item: ct.arrived });
    if (ct.pushed) this.explode(ct.pushed, 'pushed');
    for (const item of ct.expired) this.explode(item, 'fuse');
    const inHand = this.burnHeld();
    if (inHand) this.explode(inHand, 'held');
    if (this.status !== 'playing') return;

    this.heat(circuit);
    this.live = new Set(
      circuit.elements.filter((e) => Math.abs(e.current) > 1e-3).map((e) => e.id),
    );
    for (const { id } of this.powers) {
      const b = circuit.get(id);
      if (b instanceof Battery && b.charge <= 0.01) this.dead.push(id);
    }
    const changed = this.measured !== this.board.version;
    this.measured = this.board.version;
    for (const o of this.orders) {
      // 합성저항은 판이 바뀔 때만 달라진다.
      if (o.kind !== 'resistance' || changed) check(o, this.config, this.board, circuit);
      o.held = o.met ? o.held + 1 : 0;
    }
    const { hold } = this.config;
    const held = (o: Order) => o.held >= ticks(o.kind === 'balance' ? hold.balance : hold.normal);
    const done = this.orders.find(held);
    // 보스는 한 단계의 주문을 함께 맞춰야 한다.
    if (done && (!this.boss || this.orders.every(held)))
      this.cleared = this.collect(done, circuit, wireFlow);
  }

  private explode(item: BeltItem, reason: ExplodeReason): void {
    if (this.status !== 'playing') return;
    this.out.push({ type: 'explode', item, reason });
    this.blow('fuse');
  }

  /** 주문의 목표를 지나 실제로 전류가 흐르는 소자와 도선을 모으고 점수를 매긴다(spec 4.1, 4.3) */
  private collect(
    done: Order,
    circuit: Circuit,
    wireFlow: () => WireFlowResult,
  ): ClearedCircuit | null {
    const orders = [done];
    let ids: Set<string>;
    let flow: WireFlowResult;
    let limit = ACTIVE_RATIO;
    let shape: { elements: number; loops: number; junctions: number; grade: StructureGrade };
    if (done.probes) {
      const { currents } = measure(done, this.board, circuit);
      const [into, out] = done.probes.map((p) => probePort(this.board, p)) as [number, number];
      flow = new WireFlow(circuit.boardSpec).compute(circuit, { currents, into, out });
      ids = new Set([...currents].filter(([, i]) => Math.abs(i) > limit).map(([id]) => id));
      const edges: Edge[] = circuit.elements.filter((e) => ids.has(e.id));
      const [a, b] = [into, out].map((p) => circuit.netlist.portNode[p]!) as [number, number];
      // 저항계를 전지처럼 한 요소로 쳐서 고리와 접합점을 센다.
      const closed = [...edges, { id: '', a, b }];
      shape = {
        elements: edges.length,
        loops: loopCount(closed),
        junctions: junctionCount(closed),
        grade: structureGrade(edges, a, b).grade,
      };
    } else {
      const [a, b] = circuit.netlist.terminals.get(done.target!)!;
      const group = activeGroups(circuit).find((g) => g.nodes.has(a) && g.nodes.has(b));
      if (!group) return null;
      ids = new Set(group.elements.map((e) => e.id));
      flow = wireFlow();
      limit = ACTIVE_RATIO * group.totalCurrent;
      const c = complexity(group.elements);
      shape = { ...c, elements: c.elementCount };
      for (const o of this.orders) {
        if (o === done || !o.target || !o.met) continue;
        const [p, q] = circuit.netlist.terminals.get(o.target)!;
        if (group.nodes.has(p) && group.nodes.has(q)) orders.push(o);
      }
    }
    const targets = new Set(orders.flatMap((o) => (o.target ? [o.target] : [])));
    // 닫힌 스위치는 회로 엔진에서 도선이라, 흐르는 전류로 따로 찾는다.
    for (const [id, i] of flow.switches) if (Math.abs(i) > limit) ids.add(id);
    const parts = this.board.partList
      .filter(({ spec, fixed }) => (fixed ? targets.has(spec.id) : ids.has(spec.id)))
      .map((p) => p.spec);
    const probes = new Set(
      [...this.board.terminals.values()].map(([x, y]) => this.board.key(x, y)),
    );
    const wires: ClearedCircuit['wires'] = [];
    for (const [name, f] of flow.cells) {
      if (cellThroughput(f) <= limit) continue;
      const [x, y] = name.split(',').map(Number) as [number, number];
      if (probes.has(this.board.key(x, y))) continue;
      const sides = (Object.keys(f) as Side[]).filter((s) => Math.abs(f[s]!) > limit);
      wires.push({ x, y, sides });
    }
    const wheatstone =
      findWheatstone(circuit).find((m) => m.balanced && m.arms.every((id) => ids.has(id))) ?? null;
    const gold = this.tiles.find((t) => t.kind === 'bonus' && t.warn <= 0)?.cell;
    const onGold = (c: { x: number; y: number }) => !!gold && c.x === gold[0] && c.y === gold[1];
    const bonus = gold && (wires.some(onGold) || parts.some(onGold)) ? gold : null;

    const high = isHigh(shape.grade, !!wheatstone);
    const score = clearScore({
      orders: orders.map((o) => o.grade),
      elements: shape.elements,
      wires: wires.length,
      loops: shape.loops,
      junctions: shape.junctions,
      grade: shape.grade,
      special: (wheatstone ? WHEATSTONE_BONUS : 0) + (bonus ? POINTS.bonusTile : 0),
      combo: this.comboTimes,
      b2b: high && this.chain,
      perfect: orders.some(
        (o) =>
          ORDER_KINDS_EXACT.includes(o.kind) && Math.abs(o.value! - o.goal) <= PERFECT * o.goal,
      ),
    });
    const batteries = this.powers.map((p) => p.id).filter((id) => ids.has(id));
    return { orders, parts, wires, batteries, bonus, wheatstone, score };
  }

  /** 정해진 클리어를 판에 적용한다: 소자와 도선이 사라지고, 전지와 잉크가 찬다 */
  private sweepCleared(circuit: Circuit): void {
    const c = this.cleared;
    if (!c) return;
    this.cleared = null;
    for (const { id } of c.parts) this.board.detach(id);
    for (const { x, y } of c.wires) this.board.eraseCell(x, y);
    for (const o of c.orders) {
      closeOrder(o, this.board);
      this.orders.splice(this.orders.indexOf(o), 1);
    }
    for (const id of c.batteries) {
      const b = circuit.get(id);
      if (b instanceof Battery) b.recharge(this.config.battery.recharge);
    }
    const hot = this.tiles.find((t) => t.kind === 'hot' && t.warn <= 0);
    if (hot && !this.resistorAt(hot.cell)) this.dropTile(hot);
    this.ink.give(this.config.ink.clear);
    this.score += c.score.total;
    this.clears++;
    this.biggest = Math.max(this.biggest, c.score.total);
    this.bestTimes = Math.max(this.bestTimes, c.score.combo);
    this.streak++;
    this.comboLeft = ticks(this.config.combo.window);
    this.chain = isHigh(c.score.grade, !!c.wheatstone);
    this.nextOrder = this.now + ticks(this.config.gap);
    this.out.push({ type: 'clear', clear: c });
    if (this.boss && !this.orders.length && !this.waiting.length) this.advance(this.boss);
  }

  /** 보스의 다음 단계로. 마지막이면 이긴다 */
  private advance(boss: BossDef): void {
    this.step++;
    const next = this.bossStep;
    if (next) {
      this.waiting = next.orders.map(bossRecipe);
      return;
    }
    const time = this.seconds;
    const inPar = time <= boss.par;
    const timeBonus = Math.round(Math.max(0, boss.par - time) * 20);
    const gaugeBonus = Math.round((1 - this.gauge) * 500);
    const circuits = this.score;
    this.score += timeBonus + gaugeBonus;
    this.status = 'cleared';
    const stars = !inPar ? 1 : this.explosions || this.gauge > 0.3 + 1e-9 ? 2 : 3;
    const result = { time, stars, circuits, timeBonus, gaugeBonus, total: this.score } as const;
    this.out.push({ type: 'win', result });
  }

  snapshot(): unknown {
    return [
      this.status,
      this.score,
      this.level,
      this.slots,
      this.streak,
      this.comboLeft,
      this.chain,
      this.blackout,
      [this.gauge, this.step, this.waiting, [...this.revive]],
      this.orient,
      this.handSnapshot(),
      this.orders.map((o) => [o.id, o.left, o.held]),
      this.tiles,
      this.powers,
      this.conveyor.snapshot(),
      [this.orderRng.state, this.supplyRng.state, this.tileRng.state],
    ];
  }
}
