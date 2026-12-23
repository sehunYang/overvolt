import {
  FixedTicker,
  GameSession,
  RHEOSTAT_STEP,
  type Cell,
  type Command,
  type GameEvent,
  type Orient,
  type PartDef,
  type StageDef,
} from '../game';
import { Container, Sprite } from 'pixi.js';
import type { Atlas, Strip } from '../render/atlas';
import { showStrip } from '../render/atlas';
import { BeltView, FuseView, partSprite } from '../render/beltView';
import { BoardView } from '../render/boardView';
import {
  BELT_PART_Y,
  BOARD_CX,
  BOARD_CY,
  DOM_K,
  PHONE,
  SCOPE,
  WORLD_H,
  WORLD_W,
} from '../render/layout';
import { CursorView, PanelsView, type CursorKind } from '../render/panels';
import type { Pipeline } from '../render/pipeline';
import { activeGroups, complexity, type StructureGrade } from '../sim';
import { phone } from '../app/device';
import { settings } from '../app/settings';
import { niceRange, partLabel } from '../ui/format';
import { boardLabel, valueOf } from '../ui/labels';
import { AnswerPanel } from '../ui/answer';
import { wheatstoneCutin } from '../ui/cutin';
import { px } from '../ui/dom';
import { RheoSlider } from '../ui/rheoSlider';
import { Scope } from '../ui/scope';
import { Hud, readMeter, type MeterInfo } from '../ui/hud';
import { TouchPad } from '../ui/touchPad';
import { clearBanner, clearResult, overResult, PauseMenu, type FailCause } from '../ui/overlays';

const GRADE: Record<StructureGrade, number> = {
  simple: 1,
  series: 1,
  parallel: 2,
  mixed: 3,
  bridge: 4,
};
/** 이만큼 끌면 클릭이 아니라 끌기 (도트) */
const DRAG = 14;
/** 놓은 소자를 이만큼 누르고 있으면 들어 올린다 ms */
const LIFT_MS = 400;

type Mode = 'idle' | 'draw' | 'erase';

/** 스테이지 한 판. 세션(규칙)을 진행시키고, 그리고, 입력을 명령으로 바꾼다. */
export class PlayScreen {
  readonly session: GameSession;
  private readonly ticker = new FixedTicker();
  private readonly world = new Container();
  private readonly glow = new Container();
  private readonly board: BoardView;
  private readonly belt: BeltView;
  private readonly panels: PanelsView;
  private readonly cursor: CursorView;
  private readonly hud: Hud;
  private readonly meters: MeterInfo[];
  private readonly defs = new Map<string, PartDef>();
  private readonly hand = new Container();
  private readonly fuse: FuseView;
  private readonly pad: TouchPad | null;
  /** 가변저항을 눌렀을 때 뜨는 슬라이더 */
  private slider: RheoSlider | null = null;
  /** 이번에 누르면서 닫은 슬라이더(다시 누르면 닫히기만 한다) */
  private closed: string | null = null;
  private answer: { panel: AnswerPanel; index: number; target: string } | null = null;
  private scope: Scope | null = null;
  /** 보여 주는 중인 컷인들. 클리어 연출은 이것이 끝난 뒤에 온다 */
  private cutins: Promise<void> = Promise.resolve();
  /** 들고 있거나 들어 올린 소자가 그려지는 자리(도트) */
  private handAt = { x: 0, y: 0 };
  /** 옮기려고 들어 올린, 이미 놓인 소자 */
  private lifted: string | null = null;
  private liftOrient: Orient = 'h';
  /** 놓기 전에 깜빡이며 확인을 기다리는 칸(D34). 든 소자나 들어 올린 소자가 여기 있다 */
  private spot: Cell | null = null;
  private liftTimer = 0;
  /** 판을 누르고 있는 손가락. 다른 손가락은 무시한다 */
  private finger: number | null = null;
  private handKey = '';
  private handShake = 0;
  private blink = 0;
  private readonly abort = new AbortController();
  private readonly bigFx: { sprite: Sprite; strip: Strip; t: number; fps: number }[] = [];
  private readonly counts = { fuse: 0, burnout: 0, short: 0, answer: 0 };
  private readonly damage = new Map<FailCause, number>();
  private pointer = { x: BOARD_CX, y: BOARD_CY, inside: false };
  private mode: Mode = 'idle';
  private last: Cell | null = null;
  private down: { x: number; y: number; cell: Cell | null; fresh: boolean; moved: boolean } | null =
    null;
  private running = false;
  private pause: PauseMenu | null = null;
  private shake = 0;
  private dead = false;
  /** 천장 조명이 들어와 있는가(정전 스테이지에서 꺼진다) */
  private power = true;

  constructor(
    stage: StageDef,
    private readonly pipeline: Pipeline,
    private readonly atlas: Atlas,
    private readonly canvas: HTMLCanvasElement,
    private readonly ui: HTMLElement,
    private readonly on: {
      restart: () => void;
      next: (() => void) | null;
      stages: () => void;
      settings: () => void;
      debrief: (played: GameSession) => void;
      cleared: (stars: number, score: number) => void;
    },
  ) {
    this.session = new GameSession(stage, { seed: 1 });
    stage.fixed.forEach((f, i) => this.defs.set(f.id ?? `F${i}`, f));
    this.meters = this.session.board.partList.flatMap(({ spec }) =>
      spec.kind === 'ammeter' || spec.kind === 'voltmeter' || spec.kind === 'galvanometer'
        ? [{ id: spec.id, kind: spec.kind, range: this.rangeFor(spec.id, spec.kind) }]
        : [],
    );
    const wave = stage.objectives.some((o) => o.kind === 'waveform');
    this.board = new BoardView(atlas, this.session, (id) => this.rangeOf(id), {
      ...(phone ? { centerX: PHONE.boardX, centerY: PHONE.boardY } : {}),
      // 2-6의 전류는 0.3 mA쯤이라 그대로는 흐르는 것이 보이지 않는다
      ...(wave ? { gain: 1000 } : {}),
    });
    this.belt = new BeltView(atlas, this.session);
    const { rect } = this.board;
    this.panels = new PanelsView(atlas, rect.x + rect.w / 2, this.meters.length, phone, wave);
    this.cursor = new CursorView(atlas);
    this.fuse = new FuseView(atlas);
    this.world.addChild(this.board.root, this.belt.root, this.panels.root);
    this.glow.addChild(
      this.board.glow,
      this.belt.glow,
      this.hand,
      this.fuse.root,
      this.cursor.root,
    );
    pipeline.world.addChild(this.world);
    pipeline.glow.addChild(this.glow);
    pipeline.setBoard(rect, 20);
    this.hud = new Hud(this.session, this.meters, phone);
    this.pad = phone
      ? new TouchPad({
          rotate: () => this.turn(),
          pause: () => this.togglePause(),
        })
      : null;
    if (this.pad) this.hud.root.append(this.pad.root);
    this.cursor.root.visible = !phone;
    this.extras(stage);
    ui.append(this.hud.root);
    this.spread();
    this.listen();
    this.hud.lightAt = (x, y) => this.lightAt(x, y);
    this.setPower(true);
    void this.begin();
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

  /** 가변저항 슬라이더를 연다. 벨트 위에 뜨고, 바깥을 누르면 닫힌다 */
  private openSlider(id: string, max: number): void {
    this.slider = new RheoSlider(
      id,
      max,
      phone ? 3 : 2,
      { x: (phone ? PHONE.boardX : BOARD_CX) * DOM_K, bottom: WORLD_H * DOM_K - 6 },
      (ohms) => this.send({ type: 'rheostat', id, ohms }),
    );
    this.hud.root.append(this.slider.root);
  }

  private closeSlider(): void {
    this.slider?.close();
    this.slider = null;
  }

  /** 화면 폭에 맞춰 콘솔을 양끝에 놓는다 */
  spread(): void {
    this.panels.spread(this.pipeline.side);
    const { x, y } = this.panels.meterAt;
    this.pipeline.setMeter(x - 16, y - 8, 345, 78);
  }

  pauseNow(): void {
    this.stop();
    if (this.running && !this.pause && !this.session.finished) this.togglePause();
  }

  private async begin(): Promise<void> {
    if (this.session.stage.blackout && !(await this.flicker(false))) return;
    if (this.dead) return;
    await this.hud.countdown();
    this.running = !this.dead;
  }

  private setPower(on: boolean): void {
    this.power = on;
    this.pipeline.setLamp(on ? 1 : 0);
    this.panels.setLamp(on);
    this.board.glow.alpha = on ? 1 : 0.3;
    this.belt.setDark(on ? 0 : 1);
  }

  /** 천장 조명이 두세 번 깜빡인 뒤 꺼지거나 들어온다(spec 2.3b) */
  private async flicker(on: boolean): Promise<boolean> {
    if (settings.reduceMotion) {
      this.setPower(on);
      return true;
    }
    if (!(await this.wait(on ? 100 : 700))) return false;
    for (const ms of [70, 130, 60, 260, 90]) {
      this.setPower(!this.power);
      if (!(await this.wait(ms))) return false;
    }
    this.setPower(on);
    return this.wait(on ? 0 : 500);
  }

  /** 도트 좌표가 얼마나 보이는가. 셰이더의 손전등·전구 반경과 맞춘다. */
  private lightAt(x: number, y: number): number {
    if (this.power) return 1;
    if (this.held && x === this.handAt.x && Math.abs(y - this.handAt.y) < 60) return 1;
    if (Math.hypot(x - this.pointer.x, y - this.pointer.y) < 112) return 1;
    const near = this.board.bulbs.some(
      (b) => Math.hypot(x - b.x, y - b.y) < 100 * Math.sqrt(b.level),
    );
    return near ? 0.9 : settings.softDark ? 0.35 : 0.16;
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

  private rangeOf(id: string): number {
    return this.meters.find((m) => m.id === id)?.range ?? 1;
  }

  destroy(): void {
    this.dead = true;
    this.running = false;
    this.stop();
    this.abort.abort();
    this.hud.root.remove();
    this.ui.replaceChildren();
    this.world.destroy({ children: true });
    this.glow.destroy({ children: true });
  }

  // ── 입력 ───────────────────────────────────────────────

  private send(cmd: Command): void {
    if (this.running && !this.pause) this.session.input(cmd);
  }

  private listen(): void {
    const { signal } = this.abort;
    const c = this.canvas;
    const at = (e: PointerEvent | WheelEvent) => {
      const r = c.getBoundingClientRect();
      this.pointer = {
        x: ((e.clientX - r.left) / r.width) * this.pipeline.width - this.pipeline.side,
        y: ((e.clientY - r.top) / r.height) * WORLD_H,
        inside: true,
      };
    };
    c.addEventListener(
      'pointerdown',
      (e) => {
        if (this.finger !== null && this.finger !== e.pointerId) return;
        this.finger = e.pointerId;
        at(e);
        c.setPointerCapture(e.pointerId);
        if (e.button === 0) this.press();
        else if (e.button === 2) this.pressRight();
      },
      { signal },
    );
    c.addEventListener(
      'pointermove',
      (e) => {
        if (this.finger !== null && this.finger !== e.pointerId) return;
        // 빨리 움직여도 지나간 칸을 빠뜨리지 않게 모인 움직임을 하나씩 본다.
        const steps = e.getCoalescedEvents?.() ?? [];
        for (const s of steps.length ? steps : [e]) {
          at(s);
          this.move();
        }
      },
      { signal },
    );
    const up = (e: PointerEvent) => {
      if (this.finger !== e.pointerId) return;
      at(e);
      this.release();
    };
    c.addEventListener('pointerup', up, { signal });
    c.addEventListener('pointercancel', (e) => this.finger === e.pointerId && this.stop(), {
      signal,
    });
    c.addEventListener('pointerleave', () => (this.pointer.inside = false), { signal });
    c.addEventListener('contextmenu', (e) => e.preventDefault(), { signal });
    c.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        at(e);
        this.wheel(Math.sign(e.deltaY));
      },
      { signal, passive: false },
    );
    window.addEventListener(
      'keydown',
      (e) => {
        if (e.code === 'Escape' && !e.repeat) this.togglePause();
        else if (e.code === 'KeyR' && !e.repeat) this.turn();
      },
      { signal },
    );
    window.addEventListener('blur', () => this.pauseNow(), { signal });
    document.addEventListener('visibilitychange', () => document.hidden && this.pauseNow(), {
      signal,
    });
  }

  private get held() {
    return this.session.rules?.held ?? null;
  }

  /** 들어 올린 소자를 돌린다. 아니면 든 소자와 벨트의 소자를 함께 돌린다(빈손이어도 된다) */
  private turn(): void {
    if (!this.running || this.pause) return;
    if (this.lifted) this.liftOrient = this.liftOrient === 'h' ? 'v' : 'h';
    else this.send({ type: 'rotate' });
  }

  private press(): void {
    const { x, y } = this.pointer;
    const cell = this.board.cellAt(x, y);
    this.down = { x, y, cell, fresh: false, moved: false };
    this.closed = this.slider?.id ?? null;
    this.closeSlider();
    if (this.held) return;
    const item = this.belt.itemAt(x, y);
    if (this.lifted && !item) return;
    if (item) {
      this.settle();
      this.send({ type: 'pick', item: item.id });
      this.down.fresh = true;
      return;
    }
    if (!cell) return;
    if (this.pad?.tool === 'erase') {
      this.wipe(cell);
      return;
    }
    this.mode = 'draw';
    this.last = cell;
    const part = this.session.board.partAtCell(cell[0], cell[1]);
    if (part) this.liftTimer = window.setTimeout(() => this.lift(part.spec.id), LIFT_MS);
  }

  /** 꾹 누른 소자를 들어 올린다. 놓을 때까지는 원래 자리에서 계속 동작한다 */
  private lift(id: string): void {
    const part = this.session.board.part(id);
    const d = this.down;
    if (!part || !d || !this.running || this.pause || this.session.rules?.isBurnt(id)) return;
    if (Math.hypot(this.pointer.x - d.x, this.pointer.y - d.y) > DRAG) return;
    this.mode = 'idle';
    this.last = null;
    if (part.fixed) {
      this.board.deny(id);
      this.down = null;
      return;
    }
    this.lifted = id;
    this.liftOrient = part.spec.orient;
    d.fresh = true;
    if (settings.confirm) this.spot = [part.spec.x, part.spec.y];
    navigator.vibrate?.(15);
  }

  private pressRight(): void {
    if (this.held || this.lifted) {
      this.turn();
      return;
    }
    const cell = this.board.cellAt(this.pointer.x, this.pointer.y);
    if (cell) this.wipe(cell);
  }

  /** 소자면 버리고, 아니면 도선 지우기를 시작한다 */
  private wipe(cell: Cell): void {
    const part = this.session.board.partAtCell(cell[0], cell[1]);
    if (part) {
      this.send({ type: 'remove', id: part.spec.id });
      return;
    }
    this.mode = 'erase';
    this.last = cell;
    this.send({ type: 'erase', cell });
  }

  private move(): void {
    const d = this.down;
    if (d && Math.hypot(this.pointer.x - d.x, this.pointer.y - d.y) > DRAG) d.moved = true;
    if (this.mode === 'idle' || !this.last) return;
    const cell = this.board.cellAt(this.pointer.x, this.pointer.y);
    if (!cell) return;
    while (this.last[0] !== cell[0] || this.last[1] !== cell[1]) {
      const [x, y]: Cell = this.last;
      const dx = cell[0] - x;
      const dy = cell[1] - y;
      const next: Cell =
        Math.abs(dx) >= Math.abs(dy) ? [x + Math.sign(dx), y] : [x, y + Math.sign(dy)];
      if (this.mode === 'draw') this.send({ type: 'wire', from: [x, y], to: next });
      else this.send({ type: 'erase', cell: next });
      this.last = next;
    }
  }

  private release(): void {
    const { x, y } = this.pointer;
    const d = this.down;
    const moved = d?.moved || (d ? Math.hypot(x - d.x, y - d.y) > DRAG : false);
    if (d && this.mode === 'draw' && !moved && d.cell) {
      const part = this.session.board.partAtCell(d.cell[0], d.cell[1]);
      const spec = part?.spec;
      if (spec?.kind === 'switch') this.send({ type: 'toggle', id: spec.id });
      else if (spec?.kind === 'capacitor') this.send({ type: 'discharge', id: spec.id });
      else if (spec?.kind === 'rheostat' && spec.id !== this.closed) {
        this.openSlider(spec.id, spec.maxOhms ?? 100);
      }
    }
    // 끌어다 놓기와 눌러서 집고 눌러서 놓기를 모두 받는다.
    // 막 집은 자리에서 그냥 떼면 계속 들고 있는다. 확인을 끈 채 들어 올린 소자는 제자리에서도 놓인다(돌리기).
    const lets = moved || !d?.fresh || (!!this.lifted && !settings.confirm);
    if (d && (this.held || this.lifted || d.fresh) && lets) {
      const cell = this.board.cellAt(x, y);
      if (cell) this.drop(cell, moved);
      else if (this.belt.overBin(x, y)) {
        this.send(this.lifted ? { type: 'remove', id: this.lifted } : { type: 'discard' });
        this.settle();
      }
    }
    this.stop();
  }

  /** 칸에 내려놓는다. 확인하는 설정이면 먼저 깜빡이고, 그 칸을 다시 누를 때 놓는다 */
  private drop(cell: Cell, moved: boolean): void {
    const { spot } = this;
    const again = !!spot && spot[0] === cell[0] && spot[1] === cell[1];
    if (settings.confirm && !(again && !moved)) {
      if (this.free(cell)) this.spot = cell;
      else this.handShake = 0.35;
      return;
    }
    if (this.lifted) {
      this.send({ type: 'move', id: this.lifted, cell, orient: this.liftOrient });
    } else this.send({ type: 'put', cell });
    this.settle();
  }

  /** 든 소자나 들어 올린 소자를 놓을 수 있는 칸인가 */
  private free([x, y]: Cell): boolean {
    const b = this.session.board;
    const there = b.partAtCell(x, y);
    return (
      !b.blocked.has(b.key(x, y)) && (!there || there.spec.id === this.lifted) && !b.wireSides(x, y)
    );
  }

  /** 확인을 기다리던 것을 끝낸다 */
  private settle(): void {
    this.spot = null;
    this.lifted = null;
  }

  private stop(): void {
    window.clearTimeout(this.liftTimer);
    if (!this.spot) this.lifted = null;
    this.finger = null;
    this.mode = 'idle';
    this.last = null;
    this.down = null;
  }

  private hovered() {
    const cell = this.board.cellAt(this.pointer.x, this.pointer.y);
    return cell ? this.session.board.partAtCell(cell[0], cell[1]) : undefined;
  }

  private wheel(dir: number): void {
    if (this.held || this.lifted) {
      this.turn();
      return;
    }
    const part = this.hovered()?.spec;
    if (part?.kind !== 'rheostat') return;
    this.send({ type: 'rheostat', id: part.id, ohms: part.ohms - dir * RHEOSTAT_STEP });
  }

  private togglePause(): void {
    if (this.pause) {
      this.pause.close();
      return;
    }
    if (!this.running || this.session.finished) return;
    this.stop();
    this.pause = new PauseMenu({
      resume: () => (this.pause = null),
      restart: () => this.on.restart(),
      settings: () => this.on.settings(),
      stages: () => this.on.stages(),
    });
    this.ui.append(this.pause.root);
  }

  // ── 진행과 그리기 ──────────────────────────────────────

  frame(ms: number): void {
    const dt = Math.min(0.1, ms / 1000);
    const s = this.session;
    const live = this.running && !this.pause;
    if (live) {
      const ticks = this.ticker.push(ms);
      for (let i = 0; i < ticks; i++) {
        s.advance();
        for (const e of s.drainEvents()) this.handle(e);
      }
      // 확인을 기다리는 사이에 터지거나 타 버리면 그만둔다
      const lost = this.lifted
        ? !s.board.part(this.lifted) || s.rules?.isBurnt(this.lifted)
        : ticks > 0 && !this.held;
      if (lost || s.finished) this.settle();
    }
    const visualDt = this.pause ? 0 : dt;
    this.board.arrows = settings.arrows;
    this.board.lifted = this.lifted;
    const from = this.lifted ? s.board.part(this.lifted)?.spec : undefined;
    this.board.liftedHidden =
      !!from && !!this.spot && from.x === this.spot[0] && from.y === this.spot[1];
    this.board.update(visualDt);
    this.belt.update(visualDt, live && !s.finished);
    this.panels.update(s.rules?.gauge ?? 0, visualDt);
    this.meters.slice(0, this.panels.gauges.length).forEach((m, i) => {
      const v = readMeter(s, m) / m.range;
      this.panels.gauges[i]!.update(
        m.kind === 'galvanometer' ? 0.5 + v / 2 : Math.abs(v),
        visualDt,
      );
    });
    this.updateHand(visualDt);
    if (!phone) this.updateCursor(dt);
    const waiting = !!this.spot && !this.down?.moved;
    this.pad?.update(
      s.ink,
      waiting ? 'confirm' : this.held ? null : this.pad.tool,
      this.lifted ? this.liftOrient : (s.rules?.orient ?? 'h'),
    );
    if (this.slider) {
      const spec = s.board.part(this.slider.id)?.spec;
      if (spec?.kind === 'rheostat') this.slider.update(spec.ohms);
      else this.closeSlider();
    }
    if (this.answer) {
      const { panel, index, target } = this.answer;
      const ready = live && !s.finished && !!s.rules?.canAnswer(s.circuit, target);
      const parked = phone && (!!this.held || !!this.lifted);
      panel.update(ready, !!s.rules?.answered.has(index), parked);
    }
    this.scope?.update(visualDt);
    this.updateTags();
    this.hud.update();
    this.updateFx(dt);
    this.pipeline.setBulbs(this.board.bulbs);
    this.pipeline.setDark(
      this.power ? 0 : 1,
      this.pointer.x,
      this.pointer.y,
      settings.softDark ? 0.42 : 0.24,
    );
    this.pipeline.render();
  }

  private handle(e: GameEvent): void {
    if (e.type === 'rejected') {
      const { cmd, reason } = e;
      if (reason === 'no_ink') this.stop();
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

  private updateHand(dt: number): void {
    const h = this.held;
    const placed = this.lifted ? this.session.board.part(this.lifted)?.spec : undefined;
    const def = h?.item.def ?? (placed && this.defs.get(placed.id));
    const orient = h?.orient ?? this.liftOrient;
    const key = def ? `${h?.item.id ?? placed?.id}${orient}` : '';
    if (key !== this.handKey) {
      this.handKey = key;
      for (const c of this.hand.removeChildren()) c.destroy({ children: true });
      if (def) this.hand.addChild(partSprite(this.atlas, def, orient === 'v'));
    }
    // 휴대폰에서 손가락을 떼고 있으면 든 소자는 회전 버튼 위 자리에 보인다
    const spot = this.down?.moved ? null : this.spot;
    const parked = phone && !this.down && !spot;
    this.hand.visible = !!def && (parked || !!spot || this.pointer.inside);
    this.fuse.root.visible = !!h && this.hand.visible;
    this.handShake = Math.max(0, this.handShake - dt);
    if (!def) {
      this.board.mark(null, true);
      return;
    }
    const hand = PHONE.hand;
    this.blink = spot ? this.blink + dt : 0;
    this.hand.alpha = spot && Math.floor(this.blink * 5) % 2 ? 0.35 : 1;
    this.handAt = spot
      ? this.board.center(spot[0], spot[1])
      : parked
        ? { x: Math.round(WORLD_W + this.pipeline.side - hand.right), y: hand.y }
        : // 손가락에 가리지 않게 위로 띄운다
          { x: Math.round(this.pointer.x), y: Math.round(this.pointer.y) - (phone ? 56 : 0) };
    const { x, y } = this.handAt;
    const jolt = this.handShake > 0 ? (Math.floor(this.handShake * 30) % 2 ? 4 : -4) : 0;
    this.hand.position.set(x + jolt, y);
    this.hand.children[0]!.tint = this.handShake > 0 ? 0xff7a60 : 0xffffff;
    this.fuse.root.position.set(x, y - 56);
    if (h) this.fuse.update(h.item.fuseLeft / h.item.fuseTotal, dt);
    const cell = parked ? null : (spot ?? this.board.cellAt(this.pointer.x, this.pointer.y));
    this.board.mark(cell, !!cell && this.free(cell));
  }

  private updateCursor(dt: number): void {
    const { x, y } = this.pointer;
    let kind: CursorKind = 'point';
    if (this.held || this.lifted || this.belt.itemAt(x, y)) kind = 'grab';
    else if (this.mode === 'erase') kind = 'erase';
    else if (this.board.cellAt(x, y)) {
      kind = this.hovered()?.spec.kind === 'switch' && this.mode === 'idle' ? 'point' : 'iron';
    }
    // 정전에는 빈손 커서가 손전등이다
    if (!this.power && this.mode === 'idle' && kind !== 'grab') kind = 'lamp';
    const { ink } = this.session;
    this.cursor.update(
      this.pointer,
      kind,
      this.mode !== 'idle' || !!this.held || !!this.lifted,
      { value: ink.value, max: ink.max, drawing: this.mode === 'draw' },
      dt,
    );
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
    for (const item of this.session.rules?.conveyor.belt ?? []) {
      const x = this.belt.positionOf(item.id);
      if (x !== null) this.hud.tag(item.id, valueOf(item.def), x, BELT_PART_Y + 30);
    }
    const h = this.held;
    if (h && this.hand.visible) {
      this.hud.tag(h.item.id, valueOf(h.item.def), this.handAt.x, this.handAt.y + 40);
    }
  }

  // ── 끝 ────────────────────────────────────────────────

  private updateFx(dt: number): void {
    for (let i = this.bigFx.length - 1; i >= 0; i--) {
      const f = this.bigFx[i]!;
      f.t += dt;
      const n = Math.floor(f.t * f.fps);
      if (n >= f.strip.tex.length) {
        f.sprite.destroy();
        this.bigFx.splice(i, 1);
      } else showStrip(f.sprite, f.strip, n);
    }
    this.shake = settings.reduceMotion ? 0 : Math.max(0, this.shake - dt);
    const a = this.shake > 0 ? Math.ceil(this.shake * 10) : 0;
    const flip = Math.floor(this.shake * 30) % 2 ? 1 : -1;
    this.world.position.set(a * flip, -a * flip * 0.5);
    this.board.glow.position.copyFrom(this.world.position);
  }

  private async big(name: string, x: number, y: number, fps: number, scale = 1): Promise<void> {
    const s = await this.atlas.fx(name);
    if (this.dead) return;
    const sprite = new Sprite();
    showStrip(sprite, s, 0);
    sprite.position.set(x, y);
    sprite.scale.set(scale);
    this.glow.addChildAt(sprite, 1);
    this.bigFx.push({ sprite, strip: s, t: 0, fps });
  }

  private wait(ms: number): Promise<boolean> {
    return new Promise((r) => window.setTimeout(() => r(!this.dead), ms));
  }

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
        stages: () => this.on.stages(),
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
        stages: () => this.on.stages(),
      }),
    );
  }
}
