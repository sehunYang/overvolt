import { Container, Graphics, Sprite } from 'pixi.js';
import type { BoardState } from '../game';
import {
  Battery,
  Bulb,
  Capacitor,
  Meter,
  Resistor,
  type Circuit,
  sidePort,
  type PartSpec,
  type Side,
  type WireFlowResult,
} from '../sim';
import type { Atlas } from './atlas';
import { boardRect, CELL, type BoardRect } from './layout';
import type { BulbLight } from './pipeline';

/** 판 그림이 읽는 것. 플레이의 GameSession과 해설의 Lab이 맞춘다. */
export interface BoardSource {
  readonly board: BoardState;
  readonly circuit: Circuit;
  wireFlow(): WireFlowResult;
  /** 화면 칸 → 회로 엔진 칸(없으면 같다) */
  engineCell?(cx: number, cy: number): { x: number; y: number; w: number; h: number };
}

/** 이보다 작은 전류는 흐르지 않는 것으로 보인다 A */
const SHOW_CURRENT = 5e-4;
const DARK_WIRE = [0x131212, 0xb9b3ad, 0x8b8b8b, 0x424142, 0x121111];
/** 흐르는 도선. 전위가 높을수록 밝은 노랑, 낮을수록 호박색(spec 2.4) */
const LIT_WIRE = [
  [0x131212, 0x8a6020, 0xd9a240, 0x8a6020, 0x121111],
  [0x131212, 0x9c7028, 0xf2c14e, 0x9c7028, 0x121111],
  [0x131212, 0xb08230, 0xf6e3a6, 0xb08230, 0x121111],
  [0x131212, 0xb08230, 0xfff6d6, 0xb08230, 0x121111],
];
const BEAD_GAP = 24;
const CHARGE_GAP = 48;

const DELTA: Record<Side, [number, number]> = { L: [-1, 0], R: [1, 0], T: [0, -1], B: [0, 1] };

/** 전류에 따른 전자 속도(도트/초). 로그 눈금 */
export const electronSpeed = (amps: number) => 40 * Math.log1p(Math.abs(amps) / 0.05);

/** 저항 값에 맞는 색 띠 그림 이름 */
const skirtName = (ohms: number, vertical: boolean) => `${vertical ? 'v_' : ''}skirt_${ohms}`;

/** 소자 하나의 그림 */
class PartView {
  readonly root = new Container();
  private readonly body = new Sprite();
  private readonly over = new Sprite();
  private readonly extra = new Graphics();
  private readonly bands: Sprite | null = null;
  private readonly corners: Sprite | null = null;
  private shot: { name: string; t: number; fps: number } | null = null;
  private t = 0;
  private deny = 0;
  private needle = 0;
  private wasClosed: boolean;
  private wasFailed = false;
  private lastCurrent = 0;
  private readonly prefix: string;
  readonly orient: PartSpec['orient'];

  constructor(
    private readonly atlas: Atlas,
    spec: PartSpec,
    fixed: boolean,
  ) {
    this.orient = spec.orient;
    this.prefix = spec.orient === 'v' ? 'v_' : '';
    this.root.addChild(this.body, this.over, this.extra);
    this.wasClosed = spec.kind === 'switch' && spec.closed;
    if (spec.kind === 'resistor' && !spec.hidden) {
      const name = skirtName(spec.ohms, spec.orient === 'v');
      if (atlas.has(name)) {
        this.bands = atlas.sprite(name);
        this.root.addChild(this.bands);
      }
    }
    if (fixed) {
      this.corners = atlas.sprite('fixed_idle');
      this.root.addChild(this.corners);
    }
    // 전지 그림은 가로가 오른쪽 +극, 세로가 위쪽 +극이다. 보드 기본은 왼쪽·위가 +극.
    if (spec.kind === 'battery') {
      if (spec.orient === 'h' && !spec.reversed) this.body.scale.x = -1;
      if (spec.orient === 'v' && spec.reversed) this.body.scale.y = -1;
    }
  }

  denied(): void {
    this.deny = 0.6;
  }

  update(spec: PartSpec, s: BoardSource, dt: number, meterRange: number, gain: number): void {
    this.t += dt;
    const el = s.circuit.get(spec.id);
    let amps = el?.current ?? 0;
    if (spec.kind === 'switch') amps = s.wireFlow().switches.get(spec.id) ?? 0;
    amps *= gain;
    const on = Math.abs(amps) > SHOW_CURRENT;
    this.extra.clear();
    this.over.visible = false;
    let name: string;
    let fps = 10;
    let frame = -1;
    switch (spec.kind) {
      case 'resistor':
      case 'rheostat': {
        const r = el instanceof Resistor ? el : null;
        const plain = spec.kind === 'rheostat' ? 'rheo' : spec.hidden ? 'unknown' : 'res';
        name = plain;
        if (r?.failed) {
          if (!this.wasFailed) this.play('res_burnout', 12);
          name = 'res_burnout';
          fps = 0;
        } else if (r && plain === 'res') {
          // heat 0.83 = 정격 전력. 정격을 넘을 때부터 달아오른다.
          if (r.heat > 0.96) name = 'res_l3';
          else if (r.heat > 0.91) name = 'res_l2';
          else if (r.heat > 0.85) name = 'res_l1';
          else if (on) name = 'res_on';
        } else if (on) name = plain === 'rheo' ? 'rheostat_on' : 'unknown_scan';
        if (this.bands) this.bands.visible = !r?.failed;
        this.wasFailed = r?.failed ?? false;
        if (spec.kind === 'rheostat') this.knob(spec.ohms / (spec.maxOhms ?? 100), spec.orient);
        break;
      }
      case 'bulb': {
        const b = el instanceof Bulb ? el : null;
        name = 'bulb_dark';
        if (b?.failed) {
          if (!this.wasFailed) this.play('bulb_snap', 10);
          name = 'bulb_broken';
          fps = 8;
        } else if (b && b.brightness > 0.02) {
          this.over.visible = true;
          const lv = b.brightness > 1.3 ? 3 : b.brightness > 1.1 ? 2 : 1;
          this.set(this.over, `bulb_l${lv}`, this.t * 10);
          this.over.alpha = Math.min(1, 0.3 + 0.7 * b.brightness);
        }
        this.wasFailed = b?.failed ?? false;
        break;
      }
      case 'battery': {
        const b = el instanceof Battery ? el : null;
        name = on ? 'batt_l1' : 'batt';
        if (b?.failed) {
          name = 'batt_down';
        } else {
          if (this.wasFailed) this.play('batt_restore', 12);
          const over = Math.abs(amps) > (spec.ratedCurrent ?? 3);
          if (over && !this.shot) this.play('batt_short', 5);
          if (!over && this.shot?.name === 'batt_short') this.shot = null;
        }
        if (b?.failed && this.shot?.name === 'batt_short') this.shot = null;
        this.wasFailed = b?.failed ?? false;
        break;
      }
      case 'switch': {
        if (spec.closed !== this.wasClosed) {
          const i = Math.abs(this.lastCurrent);
          if (spec.closed) this.play('switch_close', 14);
          else if (i > SHOW_CURRENT) this.play(`switch_arc_${i > 1 ? 3 : i > 0.3 ? 2 : 1}`, 12);
          else this.play('switch_open_anim', 14);
          this.wasClosed = spec.closed;
        }
        name = spec.closed ? (on ? 'switch_closed' : 'sw_closed') : 'sw_open';
        break;
      }
      case 'capacitor': {
        const c = el instanceof Capacitor ? el : null;
        const f = Math.min(1, Math.abs(c?.charged ?? 0) / meterRange);
        name = f > 0.01 ? 'cap_charge' : 'cap';
        frame = Math.round(11 * f);
        if (c?.failed) {
          if (!this.wasFailed) this.play('cap_pop', 12);
          name = 'cap_pop';
          fps = 0;
          frame = -1;
        }
        this.charge(c?.failed ? 0 : f, Math.abs(c?.charged ?? 0) > 0.9 * spec.ratedVoltage);
        this.wasFailed = c?.failed ?? false;
        break;
      }
      case 'ammeter':
      case 'galvanometer':
      case 'voltmeter': {
        name = 'meter';
        const v =
          spec.kind === 'voltmeter'
            ? s.circuit.voltmeter(spec.id).volts
            : el instanceof Meter
              ? el.current
              : 0;
        const centered = spec.kind === 'galvanometer';
        const f = centered ? 0.5 + v / meterRange / 2 : Math.abs(v) / meterRange;
        this.needle += (Math.max(-0.04, Math.min(1.04, f)) - this.needle) * Math.min(1, dt * 9);
        this.dial(this.needle + 0.006 * Math.sin(this.t * 9));
        break;
      }
    }
    this.lastCurrent = amps;
    if (this.shot) {
      this.shot.t += dt;
      const i = Math.floor(this.shot.t * this.shot.fps);
      if (i < this.atlas.get(this.prefix + this.shot.name).tex.length) {
        this.set(this.body, this.shot.name, i);
      } else this.shot = null;
    }
    if (!this.shot) this.set(this.body, name, frame >= 0 ? frame : fps === 0 ? -1 : this.t * fps);
    if (this.corners) {
      this.deny = Math.max(0, this.deny - dt);
      if (this.deny > 0)
        this.atlas.show(this.corners, 'fixed_deny', Math.floor((0.6 - this.deny) * 16));
      else this.atlas.show(this.corners, 'fixed_idle', Math.floor(this.t * 8));
    }
  }

  private play(name: string, fps: number): void {
    this.shot = { name, t: 0, fps };
  }

  private set(sprite: Sprite, name: string, i: number): void {
    this.atlas.show(sprite, this.prefix + name, Math.floor(i));
  }

  /** 축전기 위(세로는 오른쪽)의 충전 표시판. f = 가득 찼을 때를 1로 본 전압, 칸은 에너지(제곱)만큼 켠다 */
  private charge(f: number, warn: boolean): void {
    this.over.visible = true;
    this.over.alpha = 1;
    const cells = Math.round(10 * f * f);
    const name = warn ? 'cap_gauge_warn' : cells === 10 ? 'cap_gauge_full' : 'cap_gauge_lit';
    this.atlas.show(this.over, name, name === 'cap_gauge_lit' ? cells : Math.floor(this.t * 10));
    if (this.orient === 'h') this.over.position.set(0, -32);
    else this.over.position.set(46, 0);
  }

  /** 판 위 계기 바늘. 눈금판 가운데 아래가 축 */
  private dial(f: number): void {
    const a = ((-58 + 116 * f) * Math.PI) / 180;
    const px = 0;
    const py = 2;
    for (let i = 0; i <= 38; i++) {
      const d = i / 2;
      this.extra
        .rect(Math.round(px + Math.sin(a) * d), Math.round(py - Math.cos(a) * d), 1, 1)
        .fill(d > 15 ? 0xaa281e : 0x262422);
    }
    this.extra.rect(-2, 1, 4, 3).fill(0x5c5852);
  }

  private knob(f: number, orient: 'h' | 'v'): void {
    // 가로: 손잡이 가운데가 도트 25(0 Ω)~69(최대), 막대 줄 3(단자 줄 17보다 14도트 위)
    const along = 25 + 44 * f - 48;
    this.over.visible = true;
    this.over.alpha = 1;
    const strip = this.atlas.get('rheo_knob');
    if (this.over.texture !== strip.tex[0]) this.over.texture = strip.tex[0]!;
    this.over.pivot.set(8, 8);
    this.over.rotation = orient === 'v' ? Math.PI / 2 : 0;
    if (orient === 'h') this.over.position.set(along, -14);
    else this.over.position.set(14, along);
  }
}

export interface BoardLook {
  centerX?: number;
  centerY?: number;
  /** true면 전자 대신 전류 방향으로 도는 노란 구슬(해설, D28) */
  charge?: boolean;
  /** 아주 작은 전류를 키워 보인다(2-6) */
  gain?: number;
  /** 판의 배율(아케이드의 큰 판) */
  scale?: number;
  /** 단자와 특수 칸은 ArcadeView가 그린다 */
  arcade?: boolean;
}

/** 판: 바닥, 도선, 전자, 소자 */
export class BoardView {
  readonly root = new Container();
  /** 조명 위에 얹는 것(전자) */
  readonly glow = new Container();
  /** 소자 아래, 소자 위, 조명 위의 덧그림 자리(아케이드). 좌표는 칸 96도트 기준이다 */
  readonly under = new Container();
  readonly over = new Container();
  readonly shine = new Container();
  readonly rect: BoardRect;
  readonly scale: number;
  /** 판 둘레 틀의 두께 */
  readonly frame: number;
  readonly bulbs: BulbLight[] = [];
  private readonly wires = new Graphics();
  private readonly beads = new Graphics();
  private readonly marks = new Graphics();
  private readonly lead = new Graphics();
  private readonly partLayer = new Container();
  private readonly fxLayer = new Container();
  private readonly views = new Map<string, PartView>();
  private readonly fx: { sprite: Sprite; name: string; t: number; fps: number }[] = [];
  private readonly phase = new Map<string, number>();
  private wireKey = '';
  private maxEmf = 1;
  private readonly charges = new Container();
  /** 도선에 전류 방향 화살표를 그린다(설정) */
  arrows = false;
  /** 옮기려고 들어 올린 소자(원래 자리에 흐리게 남는다) */
  lifted: string | null = null;
  /** 들어 올린 소자가 원래 칸에서 깜빡이는 중이면 원래 그림은 숨긴다 */
  liftedHidden = false;

  constructor(
    private readonly atlas: Atlas,
    private readonly session: BoardSource,
    /** 계측기 id → 눈금 끝 값 */
    private readonly rangeOf: (id: string) => number,
    private readonly look: BoardLook = {},
  ) {
    const b = session.board;
    const k = (this.scale = look.scale ?? 1);
    this.frame = 20 * k;
    this.rect = boardRect(b.width, b.height, look.centerX, look.centerY, k);
    // 안쪽은 배율과 상관없이 칸 96도트로 그린다.
    const root = new Container();
    const glow = new Container();
    for (const c of [root, glow]) {
      c.position.set(this.rect.x, this.rect.y);
      c.scale.set(k);
    }
    this.root.addChild(root);
    this.glow.addChild(glow);
    const [x, y, w, h] = [0, 0, b.width * CELL, b.height * CELL];
    const frame = new Sprite(atlas.nine('panel', 16, (w + 40) / 2, (h + 40) / 2));
    frame.scale.set(2);
    frame.position.set(x - 20, y - 20);
    const floorTex = atlas.get('floor').tex[0]!;
    root.addChild(frame);
    for (let r = 0; r < b.height; r++) {
      for (let c = 0; c < b.width; c++) {
        const f = new Sprite(floorTex);
        f.position.set(x + c * CELL, y + r * CELL);
        root.addChild(f);
      }
    }
    for (const k of b.blocked) {
      const c = this.local(k % b.width, Math.floor(k / b.width));
      root.addChild(atlas.sprite('blocked', c.x, c.y));
    }
    root.addChild(
      this.under,
      this.marks,
      this.wires,
      this.partLayer,
      this.lead,
      this.fxLayer,
      this.over,
    );
    glow.addChild(this.charges, this.beads, this.shine);
    if (look.arcade) {
      this.maxEmf = 12;
      return;
    }
    if (b.terminals.size) this.maxEmf = 6;
    for (const [, [cx, cy]] of b.terminals) {
      const c = this.local(cx, cy);
      this.fxLayer.addChild(atlas.sprite('probe_idle', c.x, c.y));
    }
    for (const p of b.partList) {
      if (p.spec.kind === 'battery') this.maxEmf = Math.max(this.maxEmf, p.spec.emf);
    }
  }

  /** 칸의 가운데(화면 도트) */
  center(cx: number, cy: number): { x: number; y: number } {
    const c = this.local(cx, cy);
    return { x: this.rect.x + c.x * this.scale, y: this.rect.y + c.y * this.scale };
  }

  /** 칸의 가운데(판 안쪽 좌표) */
  private local(cx: number, cy: number): { x: number; y: number } {
    return { x: cx * CELL + 48, y: cy * CELL + 48 };
  }

  /** 화면에서 칸 하나의 폭(도트) */
  get pitch(): number {
    return CELL * this.scale;
  }

  /**
   * 도선을 그리는 동안의 길잡이: 획 끝에서 손까지 이어질 선과, 아직 비어 있는 단자의 표시.
   * tip이 null이면 지운다.
   */
  guide(tip: readonly [number, number] | null, hand: { x: number; y: number }): void {
    const g = this.lead.clear();
    if (!tip) return;
    const b = this.session.board;
    const c = this.local(tip[0], tip[1]);
    const dx = (hand.x - this.rect.x) / this.scale - c.x;
    const dy = (hand.y - this.rect.y) / this.scale - c.y;
    const flat = Math.abs(dx) >= Math.abs(dy);
    const far = Math.round(Math.min(48, Math.abs(flat ? dx : dy)));
    const sign = Math.sign(flat ? dx : dy);
    for (let i = 4; i < far; i += 8) {
      const at = sign * i;
      if (flat) g.rect(c.x + at - 2, c.y - 1, 5, 3);
      else g.rect(c.x - 1, c.y + at - 2, 3, 5);
    }
    g.rect(c.x - 4, c.y - 2, 9, 5).rect(c.x - 2, c.y - 4, 5, 9);
    g.fill({ color: 0xf2c14e, alpha: 0.85 });
    const beat = 0.75 + 0.25 * Math.sin(this.time * 8);
    for (const { spec } of b.partList) {
      const p = this.local(spec.x, spec.y);
      for (const k of [-1, 1]) {
        const [ox, oy] = spec.orient === 'h' ? [k, 0] : [0, k];
        const [nx, ny] = [spec.x + ox, spec.y + oy];
        const side = ox ? (k < 0 ? 'R' : 'L') : k < 0 ? 'B' : 'T';
        if (!b.inBoard(nx, ny) || b.partAtCell(nx, ny) || b.wireSides(nx, ny)?.has(side)) continue;
        const [x, y] = [p.x + ox * 46, p.y + oy * 46];
        g.rect(x - 4, y - 5, 9, 2).rect(x - 4, y + 4, 9, 2);
        g.rect(x - 5, y - 4, 2, 9).rect(x + 4, y - 4, 2, 9);
        g.fill({ color: 0xf2c14e, alpha: beat });
      }
    }
  }

  /** 도트 좌표 → 칸. 판 밖이면 null */
  cellAt(x: number, y: number): [number, number] | null {
    const cx = Math.floor((x - this.rect.x) / (CELL * this.scale));
    const cy = Math.floor((y - this.rect.y) / (CELL * this.scale));
    return this.session.board.inBoard(cx, cy) ? [cx, cy] : null;
  }

  effect(name: string, x: number, y: number, fps: number): void {
    const sprite = this.atlas.sprite(name, x, y);
    this.fxLayer.addChild(sprite);
    this.fx.push({ sprite, name, t: 0, fps });
  }

  deny(id: string): void {
    this.views.get(id)?.denied();
  }

  /** 놓을 수 있는 칸 표시(소자를 들고 있을 때) */
  mark(cell: readonly [number, number] | null, ok: boolean): void {
    this.marks.clear();
    if (!cell) return;
    const x = cell[0] * CELL;
    const y = cell[1] * CELL;
    const color = ok ? 0xf2f0dc : 0xd2432f;
    for (let i = 4; i < 92; i += 12) {
      this.marks.rect(x + i, y + 3, 7, 2).rect(x + i, y + 91, 7, 2);
      this.marks.rect(x + 3, y + i, 2, 7).rect(x + 91, y + i, 2, 7);
    }
    this.marks.fill(color);
  }

  update(dt: number): void {
    const s = this.session;
    const seen = new Set<string>();
    this.bulbs.length = 0;
    for (const p of s.board.partList) {
      const { spec } = p;
      if (this.look.arcade && spec.kind === 'battery') continue;
      seen.add(spec.id);
      let v = this.views.get(spec.id);
      const c = this.local(spec.x, spec.y);
      if (v && v.orient !== spec.orient) {
        v.root.destroy({ children: true });
        v = undefined;
      }
      if (!v) {
        v = new PartView(this.atlas, spec, p.fixed && !this.look.arcade);
        this.views.set(spec.id, v);
        this.partLayer.addChild(v.root);
      }
      v.root.position.set(c.x, c.y);
      v.root.alpha = spec.id !== this.lifted ? 1 : this.liftedHidden ? 0 : 0.3;
      v.update(
        spec,
        s,
        dt,
        spec.kind === 'capacitor' ? this.maxEmf : this.rangeOf(spec.id),
        this.look.gain ?? 1,
      );
      const el = s.circuit.get(spec.id);
      if (el instanceof Bulb && el.brightness > 0.02) {
        const at = spec.orient === 'h' ? { x: c.x, y: c.y - 22 } : { x: c.x + 22, y: c.y };
        const k = this.scale;
        this.bulbs.push({
          x: this.rect.x + at.x * k,
          y: this.rect.y + at.y * k,
          level: el.brightness * k * k,
        });
      }
    }
    for (const [id, v] of this.views) {
      if (seen.has(id)) continue;
      v.root.destroy({ children: true });
      this.views.delete(id);
    }
    this.drawWires(dt);
    for (let i = this.fx.length - 1; i >= 0; i--) {
      const f = this.fx[i]!;
      f.t += dt;
      const n = Math.floor(f.t * f.fps);
      if (n >= this.atlas.get(f.name).tex.length) {
        f.sprite.destroy();
        this.fx.splice(i, 1);
      } else this.atlas.show(f.sprite, f.name, n);
    }
  }

  private drawWires(dt: number): void {
    const s = this.session;
    const b = s.board;
    const flow = s.wireFlow().cells;
    // 도선 그림은 모양이나 밝기 단계가 바뀔 때만 다시 그린다.
    const segs: { cx: number; cy: number; side: Side; level: number }[] = [];
    const alive = new Set<string>();
    this.beads.clear();
    this.chargeCount = 0;
    this.time += dt;
    for (let cy = 0; cy < b.height; cy++) {
      for (let cx = 0; cx < b.width; cx++) {
        const sides = b.wireSides(cx, cy);
        if (!sides) continue;
        const f = flow.get(`${cx},${cy}`);
        for (const side of sides) {
          const amps = (f?.[side] ?? 0) * (this.look.gain ?? 1);
          let level = -1;
          if (Math.abs(amps) > SHOW_CURRENT) {
            const e = s.engineCell?.(cx, cy) ?? { x: cx, y: cy, w: b.width, h: b.height };
            const v = s.circuit.portVoltage(sidePort(e.w, e.h, e.x, e.y, side)) ?? 0;
            level = Math.max(0, Math.min(3, Math.floor((v / this.maxEmf) * 3.999)));
            const key = `${cx},${cy},${side}`;
            alive.add(key);
            const gap = this.look.charge ? CHARGE_GAP : BEAD_GAP;
            const ph = ((this.phase.get(key) ?? 0) + electronSpeed(amps) * dt) % gap;
            this.phase.set(key, ph);
            if (this.look.charge) this.drawCharges(cx, cy, side, ph, amps > 0);
            else this.drawBeads(cx, cy, side, ph, amps > 0);
            if (this.arrows && amps > 0) this.drawArrow(cx, cy, side);
          }
          segs.push({ cx, cy, side, level });
        }
      }
    }
    this.charges.children.forEach((c, i) => (c.visible = i < this.chargeCount));
    for (const k of this.phase.keys()) if (!alive.has(k)) this.phase.delete(k);
    const key = segs.map((g) => `${g.cx},${g.cy}${g.side}${g.level}`).join();
    if (key === this.wireKey) return;
    this.wireKey = key;
    this.wires.clear();
    const joints = new Map<string, { x: number; y: number; sides: Side[]; level: number }>();
    for (const g of segs) {
      const c = this.local(g.cx, g.cy);
      const colors = g.level < 0 ? DARK_WIRE : LIT_WIRE[g.level]!;
      const horizontal = g.side === 'L' || g.side === 'R';
      const start = g.side === 'L' || g.side === 'T' ? -48 : 0;
      colors.forEach((color, i) => {
        if (horizontal) this.wires.rect(c.x + start, c.y - 2 + i, 48, 1);
        else this.wires.rect(c.x - 2 + i, c.y + start, 1, 48);
        this.wires.fill(color);
      });
      const jk = `${g.cx},${g.cy}`;
      const j = joints.get(jk) ?? { ...c, sides: [], level: -1 };
      j.sides.push(g.side);
      j.level = Math.max(j.level, g.level);
      joints.set(jk, j);
    }
    for (const j of joints.values()) {
      const d = j.sides.map((x) => DELTA[x]);
      const straight = d.length === 2 && d[0]![0] + d[1]![0] === 0 && d[0]![1] + d[1]![1] === 0;
      if (!straight) this.joint(j.x, j.y, j.level);
    }
  }

  /** 꺾인 곳·갈림길의 납땜 점 */
  private joint(x: number, y: number, level: number): void {
    const [, edge, core] = level < 0 ? [0, 0x8b8b8b, 0xb9b3ad] : LIT_WIRE[level]!;
    for (let dy = -3; dy <= 3; dy++) {
      const wide = 4 - Math.abs(dy);
      const half = Math.min(3, wide);
      this.wires.rect(x - half, y + dy, half * 2 + 1, 1).fill(0x3c3a38);
      if (wide > 1) this.wires.rect(x - wide + 1, y + dy, wide * 2 - 1, 1).fill(edge!);
    }
    this.wires
      .rect(x - 1, y, 3, 1)
      .rect(x, y - 1, 1, 3)
      .fill(core!);
  }

  private chargeCount = 0;
  private time = 0;

  /** 노란 구슬: 전류 방향으로 돈다(D28) */
  private drawCharges(cx: number, cy: number, side: Side, ph: number, outward: boolean): void {
    const c = this.local(cx, cy);
    const [dx, dy] = DELTA[side];
    const d = outward ? ph : CELL / 2 - ph;
    let s = this.charges.children[this.chargeCount++] as Sprite | undefined;
    if (!s) this.charges.addChild((s = new Sprite()));
    this.atlas.show(s, 'charge_bead', Math.floor(this.time * 10));
    s.position.set(Math.round(c.x + dx * d), Math.round(c.y + dy * d));
  }

  /** 칸 가운데와 변 사이의 화살촉. 전류가 나가는 쪽을 가리킨다. */
  private drawArrow(cx: number, cy: number, side: Side): void {
    const c = this.local(cx, cy);
    const [dx, dy] = DELTA[side];
    for (let i = 0; i < 6; i++) {
      const x = c.x + dx * (30 - i);
      const y = c.y + dy * (30 - i);
      this.beads.rect(x - (dy ? i : 0), y - (dx ? i : 0), dy ? 2 * i + 1 : 1, dx ? 2 * i + 1 : 1);
    }
    this.beads.fill(0xf2c14e);
  }

  /** 전자: 전류의 반대로 흐른다(spec 2.4). outward = 전류가 칸 가운데에서 변으로 나감 */
  private drawBeads(cx: number, cy: number, side: Side, ph: number, outward: boolean): void {
    const c = this.local(cx, cy);
    const [dx, dy] = DELTA[side];
    for (let k = 0; k < CELL / 2 / BEAD_GAP; k++) {
      const walked = ph + k * BEAD_GAP;
      const d = outward ? CELL / 2 - walked : walked;
      const x = Math.round(c.x + dx * d);
      const y = Math.round(c.y + dy * d);
      this.beads
        .rect(x - 2, y - 1, 5, 3)
        .rect(x - 1, y - 2, 3, 5)
        .fill(0x8a5f22);
      this.beads.rect(x - 1, y - 1, 3, 3).fill(0xfffbe9);
    }
  }
}
