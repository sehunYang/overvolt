import {
  Capacitor,
  findWheatstone,
  WheatstoneTracker,
  type Circuit,
  type Orientation,
  type SimEvent,
  type WheatstoneMatch,
} from '../sim';
import type { BoardResult, BoardState, Orient } from './board';
import type { Command } from './commands';
import { Conveyor, type BeltItem } from './conveyor';
import { evaluate, isLit, type ObjectiveStatus } from './objectives';
import { toPartSpec, type StageDef } from './stage';
import { TICK_HZ } from './ticker';

/** 과부하 게이지 상승량 (spec 3.3). answer = 3지선다 오답(D14) */
export const OVERLOAD = { fuse: 0.35, burnout: 0.25, short: 0.4, answer: 0.25 } as const;
/** 단락 폭발한 전지를 쓸 수 없는 시간 s */
export const BATTERY_DOWN = 3;
/** 특수 이벤트 보너스 */
export const WHEATSTONE_BONUS = 1500;

export type StageStatus = 'playing' | 'cleared' | 'over';
export type ExplodeReason = 'fuse' | 'pushed' | 'held';
export type OverloadCause = 'fuse' | 'burnout' | 'short' | 'answer';

export interface HeldPart {
  item: BeltItem;
  orient: Orientation;
}

export interface ScoreBreakdown {
  objectives: number;
  time: number;
  gauge: number;
  parts: number;
  special: number;
  discards: number;
  total: number;
}

export interface StageResult {
  /** 시작부터 클리어까지 s */
  clearTime: number;
  score: ScoreBreakdown;
  stars: 1 | 2 | 3;
}

export type StageEvent =
  | { type: 'arrive'; item: BeltItem }
  | { type: 'explode'; item: BeltItem; reason: ExplodeReason }
  | { type: 'overload'; cause: OverloadCause; id: string; gauge: number }
  | { type: 'battery'; id: string; state: 'down' | 'restored' }
  | { type: 'discard'; id: string }
  | { type: 'wheatstone'; match: WheatstoneMatch }
  | { type: 'answer'; objective: number; correct: boolean }
  | { type: 'clear'; result: StageResult }
  | { type: 'over' };

/** 이보다 낮으면 빈 축전기로 본다 V */
const EMPTY_VOLTS = 0.02;

/** 충전 한 번. time = 충전을 시작한 뒤 s(비어 있으면 0), sample = 목표 시각에 잰 전압 */
export interface Sweep {
  start: number;
  time: number;
  sample: number | null;
}

const ok = <T>(value: T): BoardResult<T> => ({ ok: true, value });

/**
 * 스테이지 모드 규칙(spec 1.3, 1.4, 3.2~3.4). 시간 단위는 게임 틱(60 Hz).
 * GameSession이 틱마다 부른다.
 */
export class StageRules {
  status: StageStatus = 'playing';
  /** 과부하 게이지 0..1 */
  gauge = 0;
  /** 게이지를 올린 사건 수(★★★ 조건: 0) */
  explosions = 0;
  discards = 0;
  special = 0;
  held: HeldPart | null = null;
  /** 집는 소자의 방향. 바꿀 때까지 그대로이고, 벨트의 소자도 이 방향으로 보인다 */
  orient: Orient = 'h';
  readonly conveyor: Conveyor;
  /** 모든 목표가 이어서 달성된 틱 수 */
  holdTicks = 0;
  objectives: ObjectiveStatus[];
  result: StageResult | null = null;
  readonly answered = new Set<number>();
  /** switch 목표: 전구가 켜져 있을 때 스위치를 열어 끈 적이 있는가 */
  readonly switchedOff = new Set<number>();
  /** waveform 목표: 충전을 시작한 뒤의 시간과 t초에 잰 값 */
  readonly sweeps = new Map<number, Sweep>();
  /** waveform 목표: 띠를 지났다. 방전하면 지워진다 */
  readonly traced = new Set<number>();
  /** 지난 틱의 닫힌 스위치와 켜져 있던 switch 목표 */
  private closedBefore = new Set<string>();
  private readonly litBefore = new Set<number>();
  private readonly batteryDown = new Map<string, number>();
  private readonly tracker = new WheatstoneTracker();
  private readonly bonusGiven = new Set<string>();
  private out: StageEvent[] = [];
  /** 소손·폭발한 소자(치울 때 버리기 벌점 없음) */
  private readonly burnt = new Set<string>();

  constructor(readonly stage: StageDef) {
    const cv = stage.conveyor;
    this.conveyor = new Conveyor(
      cv.items,
      Math.round(cv.interval * TICK_HZ),
      Math.round(cv.fuse * TICK_HZ),
      cv.loop,
    );
    this.objectives = stage.objectives.map(() => ({ met: false, value: null }));
  }

  get holdTarget(): number {
    return Math.round(this.stage.hold * TICK_HZ);
  }

  drain(): StageEvent[] {
    const e = this.out;
    this.out = [];
    return e;
  }

  /** 스테이지 전용 명령. 처리하지 않는 명령이면 null. */
  apply(cmd: Command, board: BoardState, circuit: Circuit): BoardResult<unknown> | null {
    if (this.status !== 'playing') return { ok: false, reason: 'not_playing' };
    switch (cmd.type) {
      case 'place':
        return { ok: false, reason: 'not_allowed' };
      case 'pick': {
        if (this.held) return { ok: false, reason: 'hand_full' };
        const item = this.conveyor.take(cmd.item);
        if (!item) return { ok: false, reason: 'not_found' };
        this.held = { item, orient: this.orient };
        return ok(item.id);
      }
      case 'rotate': {
        this.orient = this.orient === 'h' ? 'v' : 'h';
        if (this.held) this.held.orient = this.orient;
        return ok(this.orient);
      }
      case 'put': {
        if (!this.held) return { ok: false, reason: 'empty_hand' };
        const { item, orient } = this.held;
        const spec = toPartSpec(
          item.def,
          item.id,
          cmd.cell[0],
          cmd.cell[1],
          orient === 'h' ? 0 : 90,
        );
        const r = board.place(spec);
        if (r.ok) this.held = null;
        return r;
      }
      case 'discard': {
        if (!this.held) return { ok: false, reason: 'empty_hand' };
        this.discard(this.held.item.id);
        this.held = null;
        return ok(undefined);
      }
      case 'remove': {
        // 배치한 소자 회수 → 버리기(벌점). 소손된 소자 치우기는 벌점 없음(이미 게이지 벌칙).
        const part = board.part(cmd.id);
        const r = board.remove(cmd.id);
        if (r.ok && part && !this.burnt.has(cmd.id)) this.discard(cmd.id);
        this.burnt.delete(cmd.id);
        return r;
      }
      case 'move':
        // 소손된 소자는 옮길 수 없고 치우기만 된다. 나머지는 보드가 처리한다.
        return this.isBurnt(cmd.id) ? { ok: false, reason: 'not_allowed' } : null;
      case 'discharge':
        // 스위치가 닫혀 있으면 같은 틱에 다시 차기 시작하므로, 재던 것을 여기서 지운다. 방전은 세션이 한다.
        this.stage.objectives.forEach((o, i) => {
          if (o.kind !== 'waveform' || o.target !== cmd.id) return;
          this.sweeps.delete(i);
          this.traced.delete(i);
        });
        return null;
      case 'answer': {
        // D14: 미지 저항이 팔에 들어간 휘트스톤 다리가 평형일 때만 답할 수 있다. 오답은 게이지 +25%.
        const obj = this.stage.objectives[cmd.objective];
        if (!obj || obj.kind !== 'answer') return { ok: false, reason: 'not_found' };
        if (this.answered.has(cmd.objective)) return ok(true);
        if (!this.canAnswer(circuit, obj.target)) return { ok: false, reason: 'not_balanced' };
        const correct = cmd.choice === obj.correct;
        this.out.push({ type: 'answer', objective: cmd.objective, correct });
        if (correct) this.answered.add(cmd.objective);
        else this.overload('answer', obj.target);
        return ok(correct);
      }
      default:
        return null;
    }
  }

  /** 미지 저항(target)이 팔에 든 휘트스톤 다리가 평형인가(D14) */
  canAnswer(circuit: Circuit, target: string): boolean {
    return findWheatstone(circuit).some((m) => m.balanced && m.arms.includes(target));
  }

  /** 소손된 소자인가 */
  isBurnt(id: string): boolean {
    return this.burnt.has(id);
  }

  private discard(id: string): void {
    this.discards++;
    this.out.push({ type: 'discard', id });
  }

  private overload(cause: OverloadCause, id: string): void {
    this.explosions++;
    this.gauge = Math.min(1, this.gauge + OVERLOAD[cause]);
    this.out.push({ type: 'overload', cause, id, gauge: this.gauge });
  }

  /** 회로 고장(소손·폭발) */
  onSimEvent(e: SimEvent, tick: number): void {
    if (this.status !== 'playing') return;
    if (e.kind === 'battery') {
      this.overload('short', e.id);
      this.batteryDown.set(e.id, tick + Math.round(BATTERY_DOWN * TICK_HZ));
      this.out.push({ type: 'battery', id: e.id, state: 'down' });
    } else {
      this.overload('burnout', e.id);
      this.burnt.add(e.id);
    }
  }

  /** 틱 끝 처리: 전지 복구, 컨베이어·퓨즈, 목표·유지, 클리어·오버 */
  tick(circuit: Circuit, board: BoardState, tick: number): void {
    if (this.status !== 'playing') return;
    for (const [id, until] of [...this.batteryDown]) {
      if (tick >= until) {
        this.batteryDown.delete(id);
        circuit.revive(id);
        this.out.push({ type: 'battery', id, state: 'restored' });
      }
    }

    const ct = this.conveyor.tick();
    if (ct.pushed) this.explode(ct.pushed, 'pushed');
    for (const item of ct.expired) this.explode(item, 'fuse');
    if (ct.arrived) this.out.push({ type: 'arrive', item: ct.arrived });
    if (this.held) {
      this.held.item.fuseLeft--;
      if (this.held.item.fuseLeft <= 0) {
        const item = this.held.item;
        this.held = null;
        this.explode(item, 'held');
      }
    }

    // 휘트스톤 특수 이벤트(게이지와 무관, 스테이지당 검류계마다 한 번)
    for (const m of this.tracker.update(circuit, 1 / TICK_HZ)) {
      this.out.push({ type: 'wheatstone', match: m });
      if (!this.bonusGiven.has(m.galvanometer)) {
        this.bonusGiven.add(m.galvanometer);
        this.special += WHEATSTONE_BONUS;
      }
    }

    if (this.gauge >= 1) {
      this.status = 'over';
      this.out.push({ type: 'over' });
      return;
    }

    this.watchSwitches(circuit, board);
    this.watchCharging(circuit, tick);
    const ctx = {
      circuit,
      board,
      answered: this.answered,
      switchedOff: this.switchedOff,
      traced: this.traced,
    };
    this.objectives = this.stage.objectives.map((o, i) => evaluate(o, i, ctx));
    this.holdTicks = this.objectives.every((o) => o.met) ? this.holdTicks + 1 : 0;
    if (this.holdTicks >= this.holdTarget) this.clear(board, tick);
  }

  /** 켜져 있던 전구가 스위치를 여는 순간 꺼졌는지 본다. */
  private watchSwitches(circuit: Circuit, board: BoardState): void {
    if (!this.stage.objectives.some((o) => o.kind === 'switch')) return;
    const closed = new Set<string>();
    let opened = false;
    for (const { spec } of board.partList) {
      if (spec.kind !== 'switch') continue;
      if (spec.closed) closed.add(spec.id);
      else if (this.closedBefore.has(spec.id)) opened = true;
    }
    this.closedBefore = closed;
    this.stage.objectives.forEach((o, i) => {
      if (o.kind !== 'switch') return;
      const lit = isLit(circuit, o.target, o.min);
      if (opened && !lit && this.litBefore.has(i)) this.switchedOff.add(i);
      if (lit) this.litBefore.add(i);
      else this.litBefore.delete(i);
    });
  }

  /** 축전기가 빈 때부터 시간을 재다가 t초가 되면 전압이 띠 안인지 한 번 본다. */
  private watchCharging(circuit: Circuit, tick: number): void {
    this.stage.objectives.forEach((o, i) => {
      if (o.kind !== 'waveform') return;
      const cap = circuit.get(o.target);
      const v = cap instanceof Capacitor ? Math.abs(cap.charged) : 0;
      const s = this.sweeps.get(i);
      if (!s || v < EMPTY_VOLTS) {
        this.sweeps.set(i, { start: v < EMPTY_VOLTS ? tick : tick - 1, time: 0, sample: null });
        this.traced.delete(i);
        return;
      }
      s.time = (tick - s.start) / TICK_HZ;
      if (s.sample !== null || s.time < o.t) return;
      s.sample = v;
      if (v >= o.min && v <= o.max) this.traced.add(i);
    });
  }

  private explode(item: BeltItem, reason: ExplodeReason): void {
    this.out.push({ type: 'explode', item, reason });
    this.overload('fuse', item.id);
  }

  private clear(board: BoardState, tick: number): void {
    const clearTime = tick / TICK_HZ;
    const { par } = this.stage;
    const partsUsed = board.partList.filter((p) => !p.fixed).length;
    const s: ScoreBreakdown = {
      objectives: 1000 * this.stage.objectives.length,
      time: Math.round(Math.max(0, par.time - clearTime) * 20),
      gauge: Math.round((1 - this.gauge) * 500),
      parts: partsUsed <= par.parts ? 200 : 0,
      special: this.special,
      discards: 0 - 50 * this.discards, // -0 대신 0
      total: 0,
    };
    s.total = s.objectives + s.time + s.gauge + s.parts + s.special + s.discards;
    const inPar = clearTime <= par.time;
    const stars: 1 | 2 | 3 =
      inPar && this.gauge <= 0.3 + 1e-9 && this.explosions === 0 ? 3 : inPar ? 2 : 1;
    this.result = { clearTime, score: s, stars };
    this.status = 'cleared';
    this.out.push({ type: 'clear', result: this.result });
  }

  snapshot(): unknown {
    return [
      this.status,
      this.gauge,
      this.explosions,
      this.discards,
      this.special,
      this.holdTicks,
      this.orient,
      this.held && [this.held.item.id, this.held.item.fuseLeft, this.held.orient],
      [...this.answered],
      [...this.switchedOff],
      [...this.sweeps],
      [...this.batteryDown],
      this.conveyor.snapshot(),
    ];
  }
}
