import { phone } from '../app/device';
import { settings } from '../app/settings';
import {
  FixedTicker,
  RHEOSTAT_STEP,
  type Cell,
  type Command,
  type GameEvent,
  type GameSession,
  type Orient,
  type PartDef,
} from '../game';
import { Container, Sprite } from 'pixi.js';
import type { Atlas, Strip } from '../render/atlas';
import { showStrip } from '../render/atlas';
import { BeltView, FuseView, partSprite } from '../render/beltView';
import { BoardView, type BoardLook } from '../render/boardView';
import {
  BELT_PART_Y,
  BOARD_CX,
  BOARD_CY,
  DOM_K,
  LAMP_BULB_Y,
  PHONE,
  WORLD_H,
  WORLD_W,
} from '../render/layout';
import { CursorView, PanelsView, type CursorKind } from '../render/panels';
import type { Pipeline } from '../render/pipeline';
import { PauseMenu } from '../ui/overlays';
import { looseLabel, type LooseLabel } from '../ui/labels';
import { RheoSlider } from '../ui/rheoSlider';
import { TouchPad } from '../ui/touchPad';
import { WireStroke } from './wireStroke';

/** 이만큼 끌면 클릭이 아니라 끌기 (도트) */
const DRAG = 14;
/** 놓은 소자를 이만큼 누르고 있으면 들어 올린다 ms */
const LIFT_MS = 400;

type Mode = 'idle' | 'draw' | 'erase';

/** 판이 놓이는 곳 */
export interface Stagehand {
  pipeline: Pipeline;
  atlas: Atlas;
  canvas: HTMLCanvasElement;
  ui: HTMLElement;
}

export interface BoardScreenActions {
  restart: () => void;
  /** 멈춤 메뉴의 마지막 버튼: 스테이지 선택이나 메인 메뉴 */
  leave: () => void;
  settings: () => void;
}

/**
 * 판과 벨트가 있는 화면. 세션을 진행시키고, 그리고, 입력을 명령으로 바꾼다.
 * 스테이지(PlayScreen)와 아케이드(ArcadeScreen)가 저마다의 글자와 연출을 얹는다.
 */
export abstract class BoardScreen {
  protected readonly ticker = new FixedTicker();
  protected readonly world = new Container();
  protected readonly glow = new Container();
  protected readonly board: BoardView;
  protected readonly belt: BeltView;
  protected readonly panels: PanelsView;
  protected readonly cursor: CursorView;
  protected readonly defs = new Map<string, PartDef>();
  protected readonly hand = new Container();
  protected readonly fuse: FuseView;
  protected readonly pad: TouchPad | null;
  protected readonly pipeline: Pipeline;
  protected readonly atlas: Atlas;
  protected readonly canvas: HTMLCanvasElement;
  protected readonly ui: HTMLElement;
  /** 가변저항을 눌렀을 때 뜨는 슬라이더 */
  protected slider: RheoSlider | null = null;
  /** 이번에 누르면서 닫은 슬라이더(다시 누르면 닫히기만 한다) */
  private closed: string | null = null;
  /** 들고 있거나 들어 올린 소자가 그려지는 자리(도트) */
  protected handAt = { x: 0, y: 0 };
  /** 옮기려고 들어 올린, 이미 놓인 소자 */
  protected lifted: string | null = null;
  protected liftOrient: Orient = 'h';
  /** 놓기 전에 깜빡이며 확인을 기다리는 칸(D34). 든 소자나 들어 올린 소자가 여기 있다 */
  protected spot: Cell | null = null;
  private liftTimer = 0;
  /** 판을 누르고 있는 손가락. 다른 손가락은 무시한다 */
  private finger: number | null = null;
  private handKey = '';
  protected handShake = 0;
  private blink = 0;
  private readonly abort = new AbortController();
  private readonly bigFx: { sprite: Sprite; strip: Strip; t: number; fps: number }[] = [];
  protected pointer = { x: BOARD_CX, y: BOARD_CY, inside: false };
  protected mode: Mode = 'idle';
  private last: Cell | null = null;
  /** 그리는 중인 도선 한 획 */
  protected stroke: WireStroke | null = null;
  protected down: {
    x: number;
    y: number;
    cell: Cell | null;
    fresh: boolean;
    moved: boolean;
  } | null = null;
  protected running = false;
  protected pause: PauseMenu | null = null;
  protected shake = 0;
  protected dead = false;
  /** 천장 조명이 들어와 있는가(정전 스테이지에서 꺼진다) */
  protected power = true;

  /** 글자 층 */
  protected abstract readonly hudRoot: HTMLElement;
  /** 멈춤 메뉴에서 나가는 버튼의 이름 */
  protected abstract readonly leaveLabel: string;
  /** 계측기 눈금의 끝 값 */
  protected abstract rangeOf(id: string): number;
  protected abstract handle(e: GameEvent): void;
  /** 화면마다 다른 것을 그린다. dt는 멈추면 0 */
  protected abstract paint(dt: number, live: boolean): void;

  constructor(
    readonly session: GameSession,
    { pipeline, atlas, canvas, ui }: Stagehand,
    protected readonly on: BoardScreenActions,
    look: BoardLook & { gauges: number; scope?: boolean },
  ) {
    this.pipeline = pipeline;
    this.atlas = atlas;
    this.canvas = canvas;
    this.ui = ui;
    this.board = new BoardView(atlas, session, (id) => this.rangeOf(id), {
      ...(phone ? { centerX: PHONE.boardX, centerY: PHONE.boardY } : {}),
      ...look,
    });
    this.belt = new BeltView(atlas, session);
    const { rect } = this.board;
    this.panels = new PanelsView(atlas, rect.x + rect.w / 2, look.gauges, phone, look.scope);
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
    pipeline.setBoard(rect, this.board.frame);
    this.pad = phone
      ? new TouchPad({
          rotate: () => this.turn(),
          pause: () => this.togglePause(),
        })
      : null;
    this.cursor.root.visible = !phone;
    this.spread();
    this.listen();
    this.setPower(true);
  }

  /** 가변저항 슬라이더를 연다. 벨트 위에 뜨고, 바깥을 누르면 닫힌다 */
  protected openSlider(id: string, max: number): void {
    this.slider = new RheoSlider(
      id,
      max,
      phone ? 3 : 2,
      { x: (phone ? PHONE.boardX : BOARD_CX) * DOM_K, bottom: WORLD_H * DOM_K - 6 },
      (ohms) => this.send({ type: 'rheostat', id, ohms }),
    );
    this.hudRoot.append(this.slider.root);
  }

  protected closeSlider(): void {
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

  protected setPower(on: boolean): void {
    this.power = on;
    this.pipeline.setLamp(on ? 1 : 0);
    this.panels.setLamp(on);
    this.board.glow.alpha = on ? 1 : 0;
    this.belt.setDark(on ? 0 : 1);
  }

  /** 천장 조명이 두세 번 깜빡인 뒤 꺼지거나 들어온다(spec 2.3b) */
  protected async flicker(on: boolean): Promise<boolean> {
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

  /** 정전 스테이지: 천장 전구가 점점 급하게 깜빡이다가 터진다. 다시 켜지지 않는다 */
  protected async burstLamp(): Promise<boolean> {
    const { rect } = this.board;
    const x = rect.x + rect.w / 2;
    // 휴대폰은 전등이 위 띠에 가려 있어, 판 바로 위에서 조각이 쏟아진다.
    const y = phone ? rect.y - 6 : LAMP_BULB_Y;
    if (!settings.reduceMotion) {
      if (!(await this.wait(600))) return false;
      for (const ms of [90, 260, 60, 340, 70, 150, 50, 200, 40, 90, 40, 60, 40, 50]) {
        this.setPower(!this.power);
        if (!(await this.wait(ms))) return false;
      }
      // 마지막으로 지나치게 밝아졌다가
      this.setPower(true);
      this.pipeline.setLamp(1.7);
      if (!(await this.wait(170))) return false;
      this.shake = 0.3;
    }
    this.panels.broken = true;
    this.setPower(false);
    this.flare(this.atlas.get('lamp_burst'), x, y, 15);
    void this.sputter(x, y);
    return this.wait(1100);
  }

  /** 깨진 소켓에서 이따금 불티가 튄다 */
  private async sputter(x: number, y: number): Promise<void> {
    for (const ms of [2600, 4100, 6800]) {
      if (!(await this.wait(ms))) return;
      this.flare(this.atlas.get('lamp_spark'), x, y, 13);
    }
  }

  /** 도트 좌표가 얼마나 보이는가. 셰이더의 손전등·전구 반경과 맞춘다. */
  protected lightAt(x: number, y: number): number {
    if (this.power) return 1;
    if (this.held && x === this.handAt.x && Math.abs(y - this.handAt.y) < 60) return 1;
    if (Math.hypot(x - this.pointer.x, y - this.pointer.y) < 92) return 1;
    const near = this.board.bulbs.some(
      (b) => Math.hypot(x - b.x, y - b.y) < 100 * Math.sqrt(b.level),
    );
    return near ? 0.9 : settings.softDark ? 0.2 : 0;
  }

  destroy(): void {
    this.dead = true;
    this.running = false;
    this.stop();
    this.abort.abort();
    this.hudRoot.remove();
    this.ui.replaceChildren();
    this.world.destroy({ children: true });
    this.glow.destroy({ children: true });
  }

  // ── 입력 ───────────────────────────────────────────────

  protected send(cmd: Command): void {
    if (this.running && !this.pause) this.session.input(cmd);
  }

  protected listen(): void {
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
        else if (e.code === 'Space' && !e.repeat && !this.pause) {
          e.preventDefault();
          this.send({ type: 'hurry' });
        }
      },
      { signal },
    );
    window.addEventListener('blur', () => this.pauseNow(), { signal });
    document.addEventListener('visibilitychange', () => document.hidden && this.pauseNow(), {
      signal,
    });
  }

  protected get held() {
    return this.session.hands?.held ?? null;
  }

  /** 들어 올린 소자를 돌린다. 아니면 든 소자와 벨트의 소자를 함께 돌린다(빈손이어도 된다) */
  protected turn(): void {
    if (!this.running || this.pause) return;
    if (this.lifted) this.liftOrient = this.liftOrient === 'h' ? 'v' : 'h';
    else this.send({ type: 'rotate' });
  }

  protected press(): void {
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
    if (this.belt.overPress(x, y)) {
      this.send({ type: 'hurry' });
      return;
    }
    if (!cell) return;
    if (this.pad?.tool === 'erase') {
      this.wipe(cell);
      return;
    }
    this.mode = 'draw';
    this.stroke = new WireStroke(this.session.board, cell);
    const part = this.session.board.partAtCell(cell[0], cell[1]);
    if (part) this.liftTimer = window.setTimeout(() => this.lift(part.spec.id), LIFT_MS);
  }

  /** 버리기·회전·옮기기를 다 써서 거절했다(아케이드) */
  protected refused(): void {}

  /** 꾹 누른 소자를 들어 올린다. 놓을 때까지는 원래 자리에서 계속 동작한다 */
  protected lift(id: string): void {
    const part = this.session.board.part(id);
    const d = this.down;
    if (!part || !d || !this.running || this.pause || this.session.hands?.isBurnt(id)) return;
    if (Math.hypot(this.pointer.x - d.x, this.pointer.y - d.y) > DRAG) return;
    this.mode = 'idle';
    this.stroke = null;
    if (part.fixed) {
      this.board.deny(id);
      this.down = null;
      return;
    }
    if (!this.session.hands?.canEdit) {
      this.refused();
      this.down = null;
      return;
    }
    this.lifted = id;
    this.liftOrient = part.spec.orient;
    d.fresh = true;
    if (settings.confirm) this.spot = [part.spec.x, part.spec.y];
    navigator.vibrate?.(15);
  }

  protected pressRight(): void {
    if (this.held || this.lifted) {
      this.turn();
      return;
    }
    const cell = this.board.cellAt(this.pointer.x, this.pointer.y);
    if (cell) this.wipe(cell);
  }

  /** 소자면 버리고, 아니면 도선 지우기를 시작한다 */
  protected wipe(cell: Cell): void {
    const part = this.session.board.partAtCell(cell[0], cell[1]);
    if (part) {
      this.send({ type: 'remove', id: part.spec.id });
      return;
    }
    this.mode = 'erase';
    this.last = cell;
    this.send({ type: 'erase', cell });
  }

  protected move(): void {
    const d = this.down;
    if (d && Math.hypot(this.pointer.x - d.x, this.pointer.y - d.y) > DRAG) d.moved = true;
    if (this.mode === 'draw') {
      if (d?.moved) this.draw();
      return;
    }
    if (this.mode === 'idle' || !this.last) return;
    const cell = this.board.cellAt(this.pointer.x, this.pointer.y);
    if (!cell) return;
    while (this.last[0] !== cell[0] || this.last[1] !== cell[1]) {
      const [x, y]: Cell = this.last;
      const dx = cell[0] - x;
      const dy = cell[1] - y;
      const next: Cell =
        Math.abs(dx) >= Math.abs(dy) ? [x + Math.sign(dx), y] : [x, y + Math.sign(dy)];
      this.send({ type: 'erase', cell: next });
      this.last = next;
    }
  }

  /** 획을 손이 있는 곳까지 잇는다. 판 밖으로 나가도 가장자리를 따라간다 */
  private draw(end = false): void {
    const { rect, pitch } = this.board;
    const { x, y } = this.pointer;
    if (!this.running || this.pause || !this.stroke) return;
    for (const cmd of this.stroke.aim((x - rect.x) / pitch, (y - rect.y) / pitch, end)) {
      this.send(cmd);
    }
  }

  protected release(): void {
    const { x, y } = this.pointer;
    const d = this.down;
    const moved = d?.moved || (d ? Math.hypot(x - d.x, y - d.y) > DRAG : false);
    if (this.mode === 'draw' && moved) this.draw(true);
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
  protected drop(cell: Cell, moved: boolean): void {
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
  protected free([x, y]: Cell): boolean {
    const b = this.session.board;
    const there = b.partAtCell(x, y);
    return (
      !b.blocked.has(b.key(x, y)) && (!there || there.spec.id === this.lifted) && !b.wireSides(x, y)
    );
  }

  /** 확인을 기다리던 것을 끝낸다 */
  protected settle(): void {
    this.spot = null;
    this.lifted = null;
  }

  protected stop(): void {
    window.clearTimeout(this.liftTimer);
    if (!this.spot) this.lifted = null;
    this.finger = null;
    this.mode = 'idle';
    this.last = null;
    this.stroke = null;
    this.down = null;
  }

  protected hovered() {
    const cell = this.board.cellAt(this.pointer.x, this.pointer.y);
    return cell ? this.session.board.partAtCell(cell[0], cell[1]) : undefined;
  }

  protected wheel(dir: number): void {
    if (this.held || this.lifted) {
      this.turn();
      return;
    }
    const part = this.hovered()?.spec;
    if (part?.kind !== 'rheostat') return;
    this.send({ type: 'rheostat', id: part.id, ohms: part.ohms - dir * RHEOSTAT_STEP });
  }

  protected togglePause(): void {
    if (this.pause) {
      this.pause.close();
      return;
    }
    if (!this.running || this.session.finished) return;
    this.stop();
    this.pause = new PauseMenu(this.leaveLabel, {
      resume: () => (this.pause = null),
      restart: () => this.on.restart(),
      settings: () => this.on.settings(),
      leave: () => this.on.leave(),
    });
    // 멈춰 놓고 판을 들여다보며 생각할 수 없게 아케이드는 가린다.
    if (this.session.arcade) this.pause.root.classList.add('blind');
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
        ? !s.board.part(this.lifted) || s.hands?.isBurnt(this.lifted)
        : ticks > 0 && !this.held;
      if (lost || s.finished) this.settle();
    }
    const visualDt = this.pause ? 0 : dt;
    this.board.arrows = settings.arrows;
    this.board.lifted = this.lifted;
    const from = this.lifted ? s.board.part(this.lifted)?.spec : undefined;
    this.board.liftedHidden =
      !!from && !!this.spot && from.x === this.spot[0] && from.y === this.spot[1];
    // 잉크가 모자라 멈췄던 획은 잉크가 차는 대로 이어진다.
    if (live && this.down?.moved) this.draw();
    this.board.guide(this.stroke && this.down?.moved ? this.stroke.tip : null, this.pointer);
    this.board.update(visualDt);
    this.belt.update(visualDt, live && !s.finished);
    this.updateHand(visualDt);
    if (!phone) this.updateCursor(dt);
    const waiting = !!this.spot && !this.down?.moved;
    this.pad?.update(
      s.ink,
      waiting ? 'confirm' : this.held ? null : this.pad.tool,
      this.lifted ? this.liftOrient : (s.hands?.orient ?? 'h'),
    );
    if (this.slider) {
      const spec = s.board.part(this.slider.id)?.spec;
      if (spec?.kind === 'rheostat') this.slider.update(spec.ohms);
      else this.closeSlider();
    }
    this.paint(visualDt, live);
    this.updateFx(dt);
    this.pipeline.setBulbs(this.board.bulbs);
    this.pipeline.setDark(
      this.power ? 0 : 1,
      this.pointer.x,
      this.pointer.y,
      settings.softDark ? 0.2 : 0.08,
    );
    this.pipeline.render();
  }

  protected updateHand(dt: number): void {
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
    this.hand.scale.set(cell ? this.board.scale : 1);
    this.board.mark(cell, !!cell && this.free(cell));
  }

  protected updateCursor(dt: number): void {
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

  /** 벨트와 손의 소자 값 */
  protected looseTags(tag: (id: string, label: LooseLabel, x: number, y: number) => void): void {
    for (const item of this.session.hands?.conveyor.belt ?? []) {
      const x = this.belt.positionOf(item.id);
      if (x === null) continue;
      // 두 줄 이름표는 화면 아래로 잘리지 않게 올린다.
      const label = looseLabel(item.def);
      tag(item.id, label, x, BELT_PART_Y + (label.sub ? 22 : 30));
    }
    const h = this.held;
    if (h && this.hand.visible) {
      tag(h.item.id, looseLabel(h.item.def), this.handAt.x, this.handAt.y + 40 * this.hand.scale.y);
    }
  }

  protected updateFx(dt: number): void {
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

  protected async big(name: string, x: number, y: number, fps: number, scale = 1): Promise<void> {
    const s = await this.atlas.fx(name);
    if (!this.dead) this.flare(s, x, y, fps, scale);
  }

  /** 조명 위에서 한 번 보이고 사라지는 연출 */
  private flare(s: Strip, x: number, y: number, fps: number, scale = 1): void {
    const sprite = new Sprite();
    showStrip(sprite, s, 0);
    sprite.position.set(x, y);
    sprite.scale.set(scale);
    this.glow.addChildAt(sprite, 1);
    this.bigFx.push({ sprite, strip: s, t: 0, fps });
  }

  protected wait(ms: number): Promise<boolean> {
    return new Promise((r) => window.setTimeout(() => r(!this.dead), ms));
  }
}
