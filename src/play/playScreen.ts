import { phone } from '../app/device';
import { GameSession, type GameEvent, type StageDef } from '../game';
import { DOM_K, SCOPE } from '../render/layout';
import { activeGroups, complexity, type StructureGrade } from '../sim';
import { AnswerPanel } from '../ui/answer';
import { wheatstoneCutin } from '../ui/cutin';
import { px } from '../ui/dom';
import { niceRange, partLabel } from '../ui/format';
import { hasLesson, howOverlay } from '../ui/howCard';
import { Hud, readMeter, type MeterInfo } from '../ui/hud';
import { boardLabel } from '../ui/labels';
import { ko } from '../i18n/ko';
import { clearBanner, clearResult, overResult, type FailCause } from '../ui/overlays';
import { Scope } from '../ui/scope';
import { BoardScreen, type BoardScreenActions, type Stagehand } from './boardScreen';

const GRADE: Record<StructureGrade, number> = {
  simple: 1,
  series: 1,
  parallel: 2,
  mixed: 3,
  bridge: 4,
};

interface PlayActions extends BoardScreenActions {
  /** 방금 하던 스테이지를 다시 한다 */
  again: boolean;
  next: (() => void) | null;
  debrief: (played: GameSession) => void;
  cleared: (stars: number, score: number) => void;
}

const isWave = (stage: StageDef) => stage.objectives.some((o) => o.kind === 'waveform');

/** 스테이지 한 판 */
export class PlayScreen extends BoardScreen {
  private readonly hud: Hud;
  private readonly meters: MeterInfo[];
  protected readonly leaveLabel = ko.pause.stages;
  private answer: { panel: AnswerPanel; index: number; target: string } | null = null;
  private scope: Scope | null = null;
  /** 보여 주는 중인 컷인들. 클리어 연출은 이것이 끝난 뒤에 온다 */
  private cutins: Promise<void> = Promise.resolve();
  private readonly counts = { fuse: 0, burnout: 0, short: 0, answer: 0 };
  private readonly damage = new Map<FailCause, number>();

  constructor(
    stage: StageDef,
    at: Stagehand,
    protected override readonly on: PlayActions,
  ) {
    const kinds = ['ammeter', 'voltmeter', 'galvanometer'];
    super(new GameSession(stage, { seed: 1 }), at, on, {
      gauges: stage.fixed.filter((f) => kinds.includes(f.type)).length,
      scope: isWave(stage),
      // 2-6의 전류는 0.3 mA쯤이라 그대로는 흐르는 것이 보이지 않는다
      ...(isWave(stage) ? { gain: 1000 } : {}),
    });
    stage.fixed.forEach((f, i) => this.defs.set(f.id ?? `F${i}`, f));
    this.meters = this.session.board.partList.flatMap(({ spec }) =>
      spec.kind === 'ammeter' || spec.kind === 'voltmeter' || spec.kind === 'galvanometer'
        ? [{ id: spec.id, kind: spec.kind, range: this.rangeFor(spec.id, spec.kind) }]
        : [],
    );
    this.hud = new Hud(this.session, this.meters, phone);
    if (this.pad) this.hud.root.append(this.pad.root);
    this.extras(stage);
    this.ui.append(this.hud.root);
    this.hud.lightAt = (x, y) => this.lightAt(x, y);
    void this.begin();
  }

  protected get hudRoot(): HTMLElement {
    return this.hud.root;
  }

  /** 3지선다(2-5)와 파형 창(2-6) */
  private extras(stage: StageDef): void {
    stage.objectives.forEach((o, index) => {
      if (o.kind === 'answer') {
        const panel = new AnswerPanel(o, (choice) =>
          this.send({ type: 'answer', objective: index, choice }),
        );
        this.answer = { panel, index, target: o.target };
        (phone ? this.hud.root : this.hud.goalList).append(panel.root);
        if (this.pad) this.pad.quiet = true;
      } else if (o.kind === 'waveform') {
        const emf = Math.max(...stage.fixed.map((f) => f.V ?? 0));
        this.scope = new Scope(this.session, o, index, emf, phone ? 2 : DOM_K);
        if (!phone) {
          Object.assign(this.scope.root.style, {
            left: px((SCOPE.x + 18) * DOM_K),
            top: px((SCOPE.y + 18) * DOM_K),
          });
        }
        this.hud.root.append(this.scope.root);
      }
    });
  }

  private async begin(): Promise<void> {
    const { id } = this.session.stage;
    if (hasLesson(id) && !this.on.again) {
      await new Promise<void>((ok) => this.ui.append(howOverlay(id, ok)));
      if (this.dead) return;
    }
    if (this.session.stage.blackout && !(await this.flicker(false))) return;
    if (this.dead) return;
    await this.hud.countdown();
    this.running = !this.dead;
  }

  /** 눈금 끝: 그 계측기를 쓰는 목표의 값에 맞춘다. */
  private rangeFor(id: string, kind: MeterInfo['kind']): number {
    for (const o of this.session.stage.objectives) {
      if ((o.kind === 'current' || o.kind === 'voltage') && o.target === id) {
        return niceRange(o.max);
      }
    }
    return kind === 'voltmeter' ? 10 : kind === 'ammeter' ? 1 : 0.1;
  }

  protected rangeOf(id: string): number {
    return this.meters.find((m) => m.id === id)?.range ?? 1;
  }

  protected paint(dt: number, live: boolean): void {
    const s = this.session;
    this.panels.update(s.rules?.gauge ?? 0, dt);
    this.meters.slice(0, this.panels.gauges.length).forEach((m, i) => {
      const v = readMeter(s, m) / m.range;
      this.panels.gauges[i]!.update(m.kind === 'galvanometer' ? 0.5 + v / 2 : Math.abs(v), dt);
    });
    if (this.answer) {
      const { panel, index, target } = this.answer;
      const ready = live && !s.finished && !!s.rules?.canAnswer(s.circuit, target);
      const parked = phone && (!!this.held || !!this.lifted);
      panel.update(ready, !!s.rules?.answered.has(index), parked);
    }
    this.scope?.update(dt);
    this.updateTags();
    this.hud.update();
  }

  protected handle(e: GameEvent): void {
    if (e.type === 'rejected') {
      const { cmd, reason } = e;
      if (reason === 'no_ink' && cmd.type === 'wire') this.stroke?.rewind(cmd.from);
      if (cmd.type === 'put') this.handShake = 0.35;
      if (cmd.type === 'remove' && reason === 'fixed') this.board.deny(cmd.id);
      return;
    }
    if (e.type === 'sim') {
      const p = this.session.board.part(e.event.id);
      if (p) {
        const c = this.board.center(p.spec.x, p.spec.y);
        if (e.event.kind === 'battery') this.belt.explodeAt(c.x, c.y);
      }
      this.shake = 0.3;
      if (e.event.kind === 'bulb') this.hurt('bulb', 0.25);
      else if (e.event.kind !== 'battery') this.hurt('burnout', 0.25);
      return;
    }
    if (e.type !== 'stage') return;
    const ev = e.event;
    switch (ev.type) {
      case 'arrive':
        this.defs.set(ev.item.id, ev.item.def);
        break;
      case 'explode':
        if (ev.reason === 'held') this.belt.explodeAt(this.handAt.x, this.handAt.y);
        else this.belt.explode(ev.item.id);
        this.shake = 0.35;
        break;
      case 'overload':
        this.panels.bump();
        this.counts[ev.cause]++;
        if (ev.cause === 'fuse') this.hurt('fuse', 0.35);
        else if (ev.cause === 'short') this.hurt('short', 0.4);
        else if (ev.cause === 'answer') this.hurt('answer', 0.25);
        break;
      case 'discard': {
        const def = this.defs.get(ev.id);
        if (def) this.belt.drop(def);
        break;
      }
      case 'answer':
        this.answer?.panel.result(ev.correct);
        break;
      case 'wheatstone': {
        const hidden = new Set(
          this.session.board.partList.flatMap(({ spec }) =>
            spec.kind === 'resistor' && spec.hidden ? [spec.id] : [],
          ),
        );
        this.shake = Math.max(this.shake, 0.2);
        this.cutins = this.cutins.then(() =>
          this.dead ? undefined : wheatstoneCutin(this.ui, ev.match, hidden),
        );
        break;
      }
      case 'clear':
        this.on.cleared(ev.result.stars, ev.result.score.total);
        void this.finishClear();
        break;
      case 'over':
        void this.finishOver();
        break;
    }
  }

  private hurt(cause: FailCause, amount: number): void {
    this.damage.set(cause, (this.damage.get(cause) ?? 0) + amount);
  }

  private updateTags(): void {
    for (const { spec } of this.session.board.partList) {
      const def = this.defs.get(spec.id);
      if (!def) continue;
      const c = this.board.center(spec.x, spec.y);
      const vertical = spec.orient === 'v';
      if (spec.kind === 'rheostat') {
        this.hud.rheostatTag(
          spec.id,
          spec.ohms,
          vertical ? c.x - 34 : c.x,
          vertical ? c.y : c.y + 38,
        );
      } else if (this.meters.some((m) => m.id === spec.id)) {
        this.hud.tag(spec.id, spec.id, c.x, c.y + 38);
      } else if (def.type === 'unknown') {
        this.hud.tag(spec.id, partLabel(def), c.x, c.y, 'bare');
      } else {
        const l = boardLabel(spec, def, c);
        this.hud.tag(spec.id, l.text, l.x, l.y);
      }
    }
    for (const [id, [cx, cy]] of this.session.board.terminals) {
      const c = this.board.center(cx, cy);
      this.hud.tag(`단자 ${id}`, id, c.x, c.y, 'bare');
    }
    this.looseTags((id, text, x, y) => this.hud.tag(id, text, x, y));
  }

  // ── 끝 ────────────────────────────────────────────────

  private async finishClear(): Promise<void> {
    this.stop();
    this.closeSlider();
    const { rect } = this.board;
    const group = activeGroups(this.session.circuit)[0];
    const grade = group ? GRADE[complexity(group.elements).grade] : 1;
    if (!(await this.wait(350))) return;
    await this.cutins;
    if (this.dead) return;
    this.shake = grade >= 3 ? 0.4 : 0.15;
    void this.big(`clear_grade${grade}`, rect.x + rect.w / 2, rect.y + rect.h / 2, 14);
    if (!(await this.wait(900))) return;
    const banner = clearBanner(this.session.stage.id);
    this.ui.append(banner);
    if (!(await this.wait(2200))) return;
    banner.remove();
    if (!this.power) void this.flicker(true);
    this.ui.append(
      clearResult(this.session, {
        again: () => this.on.restart(),
        debrief: () => this.on.debrief(this.session),
        stages: () => this.on.leave(),
        next: this.on.next,
      }),
    );
  }

  private async finishOver(): Promise<void> {
    this.stop();
    this.closeSlider();
    this.shake = 1.2;
    const { rect } = this.board;
    void this.big('overload_blast', rect.x + rect.w / 2, rect.y + rect.h / 2, 14, 2);
    if (!(await this.wait(900))) return;
    this.pipeline.setLamp(0);
    this.panels.setLamp(false);
    if (!(await this.wait(900))) return;
    const worst = [...this.damage].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'fuse';
    this.ui.append(
      overResult(this.session, this.counts, worst, {
        again: () => this.on.restart(),
        stages: () => this.on.leave(),
      }),
    );
  }
}
