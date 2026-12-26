import { phone } from '../app/device';
import {
  arcadeStage,
  GameSession,
  type ArcadeConfig,
  type ArcadeEvent,
  type BossDef,
  type BossResult,
  type Cell,
  type GameEvent,
} from '../game';
import { ko } from '../i18n/ko';
import { ArcadeView } from '../render/arcadeView';
import { ARCADE_SCALE, GAUGES, MINI } from '../render/layout';
import { cellThroughput, MIN_CURRENT } from '../sim';
import { ArcadeHud, type NamedMeter } from '../ui/arcadeHud';
import { BossFoe, bossDeath } from '../ui/bossFoe';
import { wheatstoneCutin } from '../ui/cutin';
import { el } from '../ui/dom';
import { readMeter } from '../ui/hud';
import { boardLabel } from '../ui/labels';
import { arcadeResult, bossResult, clearBanner, num, overResult } from '../ui/overlays';
import { BoardScreen, type BoardScreenActions, type Stagehand } from './boardScreen';

const METERS = {
  ammeter: { letter: 'A', range: 1 },
  voltmeter: { letter: 'V', range: 12 },
  galvanometer: { letter: 'G', range: 0.1 },
} as const;

interface ArcadeActions extends BoardScreenActions {
  /** 끝난 판의 점수. 새 기록이면 true, 기록하지 않는 판이면 null */
  finished: (score: number, level: number) => boolean | null;
}

/** 챕터 보스. 아케이드 규칙으로 정해진 회로들을 이어서 만든다 */
export interface BossStage {
  id: string;
  def: BossDef;
  won: (stars: number, score: number) => void;
  next: (() => void) | null;
}

type Note = keyof typeof ko.arcade.notes;

/** 아케이드 한 판(spec 4) */
export class ArcadeScreen extends BoardScreen {
  protected readonly leaveLabel: string;
  private readonly boss: BossStage | null;
  private readonly counts = { fuse: 0, burnout: 0, short: 0, answer: 0 };
  private readonly hud: ArcadeHud;
  private readonly view: ArcadeView;
  private meters: NamedMeter[] = [];
  private readonly told = new Set<Note>();
  private shouted = -1;
  /** 보스가 맞은 단계 */
  private beaten = 0;
  private foe: BossFoe | null = null;
  /** 보스 방의 붉은 경보 빛. 게이지가 오를수록 짙다 */
  private alarm: HTMLElement | null = null;

  constructor(
    config: ArcadeConfig,
    { seed, level = 1, boss }: { seed: number; level?: number; boss?: BossStage },
    at: Stagehand,
    protected override readonly on: ArcadeActions,
  ) {
    const session = new GameSession(arcadeStage(config, boss?.id), {
      seed,
      mode: 'arcade',
      arcade: config,
      level,
      ...(boss ? { boss: boss.def } : {}),
    });
    super(session, at, on, { gauges: GAUGES.length, scale: ARCADE_SCALE, arcade: true });
    this.boss = boss ?? null;
    this.leaveLabel = boss ? ko.pause.stages : ko.arcade.menu;
    this.atlas.smooth(true);
    this.view = new ArcadeView(this.atlas, this.board, session.arcade!);
    this.hud = new ArcadeHud(session, phone);
    const { rect } = this.board;
    this.hud.place(rect.x + rect.w / 2, rect.y + 70);
    if (this.pad) this.hud.root.append(this.pad.root);
    this.ui.append(this.hud.root);
    this.hud.lightAt = (x, y) => this.lightAt(x, y);
    if (boss) {
      this.alarm = el('div', { class: 'boss-alarm in-play' });
      this.hud.root.prepend(this.alarm);
      this.foe = new BossFoe(boss.id.split('-')[0]!, boss.def.steps.length);
      this.hud.root.classList.add('boss');
      this.hud.root.append(this.foe.root);
    }
    void this.begin();
  }

  protected get hudRoot(): HTMLElement {
    return this.hud.root;
  }

  override destroy(): void {
    super.destroy();
    this.atlas.smooth(false);
  }

  private async begin(): Promise<void> {
    await this.hud.countdown();
    this.running = !this.dead;
  }

  protected rangeOf(id: string): number {
    return this.meters.find((m) => m.id === id)?.range ?? 1;
  }

  /** 판 위 계측기에 이름을 붙인다. 치운 이름은 다시 쓴다 */
  private nameMeters(): void {
    const parts = this.session.board.partList.map((p) => p.spec);
    this.meters = this.meters.filter((m) => parts.some((p) => p.id === m.id));
    for (const { id, kind } of parts) {
      if (kind !== 'ammeter' && kind !== 'voltmeter' && kind !== 'galvanometer') continue;
      if (this.meters.some((m) => m.id === id)) continue;
      const { letter, range } = METERS[kind];
      let n = 1;
      while (this.meters.some((m) => m.name === letter + n)) n++;
      this.meters.push({ id, kind, range, name: letter + n });
    }
  }

  protected paint(dt: number): void {
    const s = this.session;
    const rules = s.arcade!;
    this.nameMeters();
    // 주문에 걸린 계측기를 큰 계기에 먼저 보인다.
    const wanted = (m: NamedMeter) => (rules.orders.some((o) => o.target === m.id) ? 0 : 1);
    const shown = [...this.meters]
      .sort((a, b) => wanted(a) - wanted(b))
      .slice(0, GAUGES.length + MINI.max);
    const level = (m: NamedMeter) => {
      const v = readMeter(s, m) / m.range;
      return m.kind === 'galvanometer' ? 0.5 + v / 2 : Math.abs(v);
    };
    this.panels.gauges.forEach((g, i) => g.update(shown[i] ? level(shown[i]!) : 0, dt));
    this.panels.updateMinis(
      shown.slice(GAUGES.length).map((m) => ({ id: m.id, f: level(m) })),
      dt,
    );
    this.panels.update(rules.danger(s.circuit), dt);
    const last = !!rules.boss && rules.step >= rules.boss.steps.length - 1;
    this.alarm?.style.setProperty(
      '--heat',
      String(0.35 + 0.65 * Math.max(rules.gauge, last ? 0.5 : 0)),
    );
    const flow = s.wireFlow().cells;
    const flows = ([x, y]: Cell) => {
      const f = flow.get(`${x},${y}`);
      const part = s.board.partAtCell(x, y);
      const i = f ? cellThroughput(f) : Math.abs(s.circuit.get(part?.spec.id ?? '')?.current ?? 0);
      return i > MIN_CURRENT * 1000;
    };
    this.view.update(s.circuit, flows, dt);
    this.tags();
    // 휴대폰에서는 작은 계기가 보스의 자리를 쓴다.
    this.foe?.root.classList.toggle('tucked', phone && shown.length > GAUGES.length);
    this.hud.update(
      shown,
      (i) => this.panels.gauges[i]!.root,
      (i) => this.panels.miniAt(i),
    );
  }

  private tags(): void {
    const { board } = this.session;
    const k = this.board.scale;
    for (const { spec, fixed } of board.partList) {
      const c = this.board.center(spec.x, spec.y);
      const meter = this.meters.find((m) => m.id === spec.id);
      if (spec.kind === 'battery') {
        this.hud.tag(spec.id, `${spec.emf}V`, c.x, c.y - 38 * k, 'hot');
      } else if (meter) {
        this.hud.tag(spec.id, meter.name, c.x, c.y + (fixed ? -40 : 38) * k);
      } else if (spec.kind === 'rheostat') {
        const v = spec.orient === 'v';
        this.hud.rheostatTag(spec.id, spec.ohms, v ? c.x - 34 * k : c.x, v ? c.y : c.y + 38 * k);
      } else if (!fixed) {
        const def = this.defs.get(spec.id);
        if (!def) continue;
        const l = boardLabel(spec, def, { x: 0, y: 0 });
        this.hud.tag(spec.id, l.text, c.x + l.x * k, c.y + l.y * k);
      }
    }
    for (const [id, [x, y]] of board.terminals) {
      const c = this.board.center(x, y);
      this.hud.tag(`단자 ${id}`, id, c.x, c.y, 'bare');
    }
    this.looseTags((id, text, x, y) => this.hud.tag(id, text, x, y, 'loose'));
  }

  /** 처음 만나는 규칙은 한 번만 알린다 */
  private tell(note: Note): void {
    if (this.told.has(note)) return;
    this.told.add(note);
    this.hud.say(ko.arcade.notes[note]);
  }

  protected handle(e: GameEvent): void {
    if (e.type === 'rejected') {
      const { cmd, reason } = e;
      if (reason === 'no_ink' && cmd.type === 'wire') this.stroke?.rewind(cmd.from);
      if (cmd.type === 'put') this.handShake = 0.35;
      if (reason === 'no_slots') this.refused();
      return;
    }
    if (e.type === 'sim') {
      const p = this.session.board.part(e.event.id);
      if (p) {
        const c = this.board.center(p.spec.x, p.spec.y);
        this.belt.explodeAt(c.x, c.y);
      }
      this.shake = 0.3;
      return;
    }
    if (e.type === 'arcade') this.event(e.event);
  }

  protected override refused(): void {
    this.belt.refuse();
    this.hud.say(ko.arcade.notes.slots, 2000);
  }

  private event(e: ArcadeEvent): void {
    const t = ko.arcade;
    const at = ([x, y]: Cell) => this.board.center(x, y);
    switch (e.type) {
      case 'arrive':
        this.defs.set(e.item.id, e.item.def);
        break;
      case 'explode':
        if (e.reason === 'held') this.belt.explodeAt(this.handAt.x, this.handAt.y);
        else this.belt.explode(e.item.id);
        break;
      case 'discard': {
        const def = this.defs.get(e.id);
        if (def) this.belt.drop(def);
        break;
      }
      case 'quick': {
        const c = at(e.cell);
        this.hud.float(c.x, c.y - 30, t.quick, [], 'small');
        break;
      }
      case 'missed': {
        const { cells, probes } = e.order;
        for (const cell of cells) this.view.play([probes ? 'probe_vanish' : 'order_miss'], cell);
        const c = at(cells[0]!);
        this.hud.float(c.x, c.y, t.missed, [], 'miss');
        break;
      }
      case 'clear': {
        const { clear: c } = e;
        const { boss, step } = this.session.arcade!;
        if (boss && step !== this.beaten) this.foe?.hit(boss.steps.length - step);
        this.beaten = step;
        this.view.clear(c);
        this.shake = Math.max(this.shake, 0.15);
        const cells = [...c.parts, ...c.wires].map(({ x, y }) => at([x, y]));
        const mean = (k: 'x' | 'y') => cells.reduce((a, p) => a + p[k], 0) / cells.length;
        const { combo, b2b, perfect, orders, total } = c.score;
        const extra = [
          combo > 1 ? `COMBO ×${combo}` : '',
          b2b ? 'B2B ×1.5' : '',
          perfect ? 'PERFECT ×1.5' : '',
          orders.length > 1 ? 'DOUBLE ×2' : '',
        ].filter(Boolean);
        this.hud.float(mean('x'), mean('y'), `+${num(total)}`, extra);
        if (c.wheatstone) void wheatstoneCutin(this.ui, c.wheatstone, new Set(), true);
        break;
      }
      case 'order': {
        // 보스의 새 단계를 크게 알린다. 한 단계의 둘째 주문은 넘어간다.
        const { boss, step } = this.session.arcade!;
        if (!boss || step === this.shouted) break;
        this.shouted = step;
        const last = step === boss.steps.length - 1;
        this.hud.shout(last ? ko.boss.last : `${step + 1} / ${boss.steps.length}`);
        if (boss.steps[step]!.orders.length > 1) this.hud.say(ko.boss.together);
        break;
      }
      case 'power':
        if (e.state === 'dead') {
          this.view.play(['power_dead', 'power_vanish'], e.port.cell);
          this.tell('dead');
        }
        break;
      case 'tile':
        if (e.state === 'on') this.tell(e.tile.kind);
        else if (e.state === 'off') this.view.tileOff(e.tile);
        break;
      case 'level':
        this.hud.shout(t.level(e.level));
        break;
      case 'blackout':
        if (e.on) this.tell('blackout');
        // 보스의 정전은 끝까지 이어지므로 전구가 깨진다. 아케이드는 10초 뒤 다시 들어온다.
        void (this.boss ? this.burstLamp() : this.flicker(!e.on));
        break;
      case 'overload':
        this.panels.bump();
        this.foe?.rage();
        if (e.cause === 'missed') break;
        this.counts[e.cause === 'bulb' ? 'burnout' : e.cause]++;
        break;
      case 'win':
        void this.finishWin(e.result);
        break;
      case 'over':
        void this.finishOver();
        break;
    }
  }

  private async finishWin(result: BossResult): Promise<void> {
    const boss = this.boss!;
    this.stop();
    this.closeSlider();
    boss.won(result.stars, result.total);
    if (!(await this.wait(1100))) return;
    await bossDeath(this.ui, boss.id.split('-')[0]!);
    if (this.dead) return;
    const banner = clearBanner(boss.id);
    this.ui.append(banner);
    if (!(await this.wait(2200))) return;
    banner.remove();
    this.ui.append(
      bossResult(this.session, result, {
        again: () => this.on.restart(),
        stages: () => this.on.leave(),
        next: boss.next,
      }),
    );
  }

  private async finishOver(): Promise<void> {
    this.stop();
    this.closeSlider();
    const { score, level } = this.session.arcade!;
    const isBest = this.boss ? null : this.on.finished(score, level);
    this.shake = 1.2;
    const { rect } = this.board;
    if (!(await this.wait(350))) return;
    void this.big('overload_blast', rect.x + rect.w / 2, rect.y + rect.h / 2, 14, 2);
    if (!(await this.wait(900))) return;
    this.pipeline.setLamp(0);
    this.panels.setLamp(false);
    if (!(await this.wait(900))) return;
    if (this.boss) {
      this.ui.append(
        overResult(this.session, this.counts, this.session.arcade!.cause ?? 'fuse', {
          again: () => this.on.restart(),
          stages: () => this.on.leave(),
        }),
      );
      return;
    }
    this.ui.append(
      arcadeResult(this.session, isBest, {
        again: () => this.on.restart(),
        leave: () => this.on.leave(),
      }),
    );
  }
}
