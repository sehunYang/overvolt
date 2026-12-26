import { Container, Graphics, Sprite } from 'pixi.js';
import type { Atlas } from './atlas';
import {
  GAUGE,
  GAUGE_ANGLE,
  GAUGES,
  GOALS,
  LAMP_Y,
  MINI,
  OVERVOLT,
  PHONE,
  SCOPE,
  WORLD_W,
} from './layout';

const RAD = Math.PI / 180;

/** 왼쪽 큰 계기의 바늘 */
class GaugeView {
  readonly root = new Container();
  private readonly needle = new Graphics();
  private value = 0;
  private speed = 0;
  private t = 0;

  constructor(atlas: Atlas, x: number, y: number) {
    const body = atlas.sprite('gauge');
    body.tint = 0x9e9e9e;
    this.root.addChild(body, this.needle);
    this.root.position.set(x, y);
  }

  /** f: 눈금 0..1. 실제 바늘처럼 살짝 지나쳤다 돌아온다. */
  update(f: number, dt: number): void {
    this.t += dt;
    const goal = Math.max(-0.02, Math.min(1.03, f));
    const step = Math.min(dt, 1 / 30);
    this.speed += ((goal - this.value) * 160 - this.speed * 15) * step;
    this.value += this.speed * step;
    const v = this.value + 0.004 * Math.sin(this.t * 7.8) + 0.002 * Math.sin(this.t * 23);
    const a = (GAUGE_ANGLE.from + (GAUGE_ANGLE.to - GAUGE_ANGLE.from) * v) * RAD;
    const g = this.needle.clear();
    const len = GAUGE.radius * 0.96;
    for (let d = 0; d < len; d++) {
      const x = GAUGE.pivotX + Math.cos(a) * d;
      const y = GAUGE.pivotY + Math.sin(a) * d;
      if (y > GAUGE.dialBottom) continue; // 축은 눈금판 아래 테두리 뒤에 있다
      const w = d < len * 0.6 ? 2 : 1;
      g.rect(Math.round(x), Math.round(y), w, 1).fill(d > len * 0.86 ? 0x98261c : 0x100e0d);
    }
  }
}

/** 셋째부터 접히는 작은 계기 */
class MiniView {
  readonly root = new Container();
  private readonly body = new Sprite();
  private readonly needle = new Graphics();
  private value = 0;
  private t = 0;

  constructor(private readonly atlas: Atlas) {
    this.root.addChild(this.body, this.needle);
    this.body.tint = 0x9e9e9e;
  }

  update(f: number, dt: number): void {
    const n = Math.floor(this.t * 14);
    this.t += dt;
    const opening = n < this.atlas.get('mini_in').tex.length;
    this.atlas.show(this.body, opening ? 'mini_in' : 'mini_meter', opening ? n : 0);
    this.value += (Math.max(-0.02, Math.min(1.03, f)) - this.value) * Math.min(1, dt * 9);
    const g = this.needle.clear();
    if (opening) return;
    const a = (-162 + 144 * (this.value + 0.004 * Math.sin(this.t * 8))) * RAD;
    for (let d = 0; d < 15; d += 0.5) {
      const x = Math.round(30 + Math.cos(a) * d * 1.2);
      const y = Math.round(26 + Math.sin(a) * d);
      if (y < 27) g.rect(x, y, 1, 1).fill(d > 12 ? 0x98261c : 0x100e0d);
    }
  }
}

/** 천장 전등, 계기 둘, 목표 칸, 과부하 게이지 */
export class PanelsView {
  readonly root = new Container();
  readonly gauges: GaugeView[] = [];
  private readonly minis = new Map<string, MiniView>();
  private side = 0;
  private readonly cells = new Graphics();
  private readonly meter: Sprite;
  private readonly lamp: Sprite;
  private readonly frames = new Container();
  /** 과부하 게이지 자리 */
  meterAt: { x: number; y: number } = OVERVOLT;
  private shown = 0;
  private flash = 0;
  private t = 0;

  constructor(
    private readonly atlas: Atlas,
    boardX: number,
    gaugeCount: number,
    private readonly phone: boolean,
    scope = false,
  ) {
    const lamp = (this.lamp = atlas.sprite('lamp', boardX, 0));
    lamp.y = LAMP_Y + 2 - lamp.height;
    lamp.visible = !phone; // 휴대폰은 위 띠가 가린다
    this.root.addChild(lamp, this.frames);
    for (const g of GAUGES.slice(0, gaugeCount)) {
      const v = new GaugeView(atlas, g.x, g.y);
      this.gauges.push(v);
      this.root.addChild(v.root);
    }
    const goals = new Sprite(
      atlas.nine('panel', 16, GOALS.w / 2, (scope ? SCOPE.goalsH : GOALS.h) / 2),
    );
    goals.scale.set(2);
    goals.position.set(GOALS.x, GOALS.y);
    goals.tint = 0x6b6b6b;
    goals.visible = !phone;
    this.meter = atlas.sprite('overvolt', OVERVOLT.x, OVERVOLT.y);
    this.meter.tint = 0xb0b0b0;
    this.root.addChild(goals, this.meter, this.cells);
    if (scope && !phone) {
      const box = new Sprite(atlas.nine('screen', 18, SCOPE.w / 2, SCOPE.h / 2));
      box.scale.set(2);
      box.position.set(SCOPE.x, SCOPE.y);
      box.tint = 0x9e9e9e;
      this.root.addChild(box);
    }
  }

  /** i번째 작은 계기의 왼쪽 위(도트) */
  miniAt(i: number): { x: number; y: number } {
    const [x, y] = this.phone ? [PHONE.gaugeX - this.side, PHONE.miniY] : [MINI.x, MINI.y];
    return { x: x + (i % 2) * MINI.stepX, y: y + Math.floor(i / 2) * MINI.stepY };
  }

  /** 작은 계기들. id가 새로 오면 접혀 들어온다 */
  updateMinis(list: readonly { id: string; f: number }[], dt: number): void {
    for (const [id, v] of this.minis) {
      if (list.some((m) => m.id === id)) continue;
      v.root.destroy({ children: true });
      this.minis.delete(id);
    }
    list.forEach(({ id, f }, i) => {
      let v = this.minis.get(id);
      if (!v) {
        this.minis.set(id, (v = new MiniView(this.atlas)));
        this.root.addChild(v.root);
      }
      const { x, y } = this.miniAt(i);
      v.root.position.set(x, y);
      v.update(f, dt);
    });
  }

  /** 휴대폰: 화면 폭이 바뀔 때마다 위 띠와 콘솔을 양끝에 다시 놓는다. side = 가운데 양옆에 더 보이는 폭 */
  spread(side: number): void {
    this.side = side;
    if (!this.phone) return;
    for (const c of this.frames.removeChildren()) {
      (c as Sprite).texture.destroy(true);
      c.destroy();
    }
    const left = -side;
    const right = WORLD_W + side;
    const plate = (x: number, y: number, w: number, h: number) => {
      const s = new Sprite(this.atlas.nine('panel', 16, Math.round(w / 2), Math.round(h / 2)));
      s.scale.set(2);
      s.position.set(x, y);
      s.tint = 0x6b6b6b;
      this.frames.addChild(s);
    };
    const c = PHONE.console;
    plate(left, 0, right - left, PHONE.strip);
    plate(left + c.edge, c.y, c.w, c.h);
    plate(right - c.edge - c.w, c.y, c.w, c.h);
    this.gauges.forEach((g, i) => g.root.position.set(left + PHONE.gaugeX, PHONE.gaugeY[i]!));
    this.meterAt = { x: right - PHONE.overvolt.right, y: PHONE.overvolt.y };
  }

  /** 깨진 전구는 다시 켜지지 않는다 */
  broken = false;

  setLamp(on: boolean): void {
    this.atlas.show(this.lamp, this.broken ? 'lamp_broken' : on ? 'lamp' : 'lamp_off');
  }

  bump(): void {
    this.flash = 0.5;
  }

  update(overload: number, dt: number): void {
    this.t += dt;
    this.flash = Math.max(0, this.flash - dt);
    this.shown += Math.max(-dt, Math.min(dt * 0.7, overload - this.shown));
    const shake = this.flash > 0 ? (Math.floor(this.flash * 24) % 2 ? 2 : -2) : 0;
    this.meter.position.set(this.meterAt.x + shake, this.meterAt.y);
    this.cells.position.copyFrom(this.meter.position);
    // 창: 도트 59~297 × 14~47, 기울어진 10칸(위가 12도트 오른쪽)
    const g = this.cells.clear();
    const [x0, x1, y0, y1, slant] = [59, 297, 14, 47, 12];
    const cw = (x1 - x0 + 1 - slant) / 10;
    const pulse = overload >= 0.7 ? 0.75 + 0.25 * Math.sin(this.t * 7) : 1;
    for (let i = 0; i < 10; i++) {
      const part = Math.min(1, Math.max(0, this.shown * 10 - i));
      if (part <= 0.01) break;
      const tones =
        i < 6
          ? [0xfffbe9, 0xf6e3a6, 0xf2c14e, 0xb08230]
          : i === 6
            ? [0xf6e3a6, 0xf2c14e, 0xb08230, 0x785424]
            : [0xff9a80, 0xe8604a, 0xd2432f, 0x7a2219];
      const lead = part < 1 || (this.flash > 0 && Math.floor(this.flash * 12) % 2 === 0);
      for (let y = y0; y <= y1; y++) {
        const t = (y - y0) / (y1 - y0);
        const x = x0 + i * cw + 2 + (1 - t) * slant;
        const color =
          lead && t > 0.1 && t < 0.4
            ? 0xfffbe9
            : tones[t < 0.12 ? 0 : t < 0.35 ? 1 : t < 0.75 ? 2 : 3]!;
        g.rect(Math.round(x), y, Math.max(1, Math.round((cw - 2) * part)), 1).fill({
          color,
          alpha: pulse,
        });
      }
    }
  }
}

export type CursorKind = 'point' | 'iron' | 'erase' | 'grab' | 'lamp';

/** 게임 커서와 그 옆의 도선 잉크 통 */
export class CursorView {
  readonly root = new Container();
  private readonly cursor = new Sprite();
  private readonly ink = new Container();
  private readonly tube: Sprite;
  private readonly fill = new Graphics();
  private t = 0;
  private show = 0;

  constructor(private readonly atlas: Atlas) {
    this.tube = atlas.sprite('ink_draw');
    this.tube.pivot.set(0, 0);
    this.ink.addChild(this.tube, this.fill);
    this.root.addChild(this.ink, this.cursor);
  }

  update(
    at: { x: number; y: number; inside: boolean },
    kind: CursorKind,
    active: boolean,
    ink: { value: number; max: number; drawing: boolean },
    dt: number,
  ): void {
    this.t += dt;
    this.root.visible = at.inside;
    const x = Math.round(at.x);
    const y = Math.round(at.y);
    const loop = kind === 'iron' ? 'cur_iron_hot' : kind === 'erase' ? 'cur_erase_rub' : null;
    if (active && loop) this.atlas.show(this.cursor, loop, Math.floor(this.t * 12));
    else if (active && kind === 'grab') this.atlas.show(this.cursor, 'cur_grab_close', 4);
    else this.atlas.show(this.cursor, `cur_${kind}`, 0);
    this.cursor.position.set(x, y);
    this.show = Math.max(0, Math.min(1, this.show + (ink.drawing ? dt * 7 : -dt * 5)));
    this.ink.visible = this.show > 0;
    if (!this.ink.visible) return;
    const units = Math.floor(ink.value + 1e-9);
    this.atlas.show(this.tube, units < 1 ? 'ink_empty' : 'ink_draw', Math.floor(this.t * 10));
    this.tube.pivot.set(0, 0);
    this.ink.scale.set(this.show);
    // 화면 오른쪽·위쪽 끝에서는 반대편에 둔다
    this.ink.position.set(x + (x > 1200 ? -56 : 22), Math.max(4, y - 60));
    // 창: 도트 15~19 × 32~71, 20칸
    const lit = Math.ceil((units / ink.max) * 20);
    const g = this.fill.clear();
    for (let i = 0; i < lit; i++) {
      const top = 70 - i * 2;
      g.rect(15, top, 5, 2).fill(units <= 3 ? 0xd2432f : 0xf2c14e);
      g.rect(15, top, 1, 2).fill(units <= 3 ? 0xff9a80 : 0xfffbe9);
      if (i % 5 === 4 && i < 19) g.rect(15, top, 5, 1).fill(0x8a5f22);
    }
  }
}
