import { Container, Graphics, Sprite } from 'pixi.js';
import { BELT_SLOTS, type BeltItem, type GameSession } from '../game';
import type { PartDef } from '../game';
import type { Atlas } from './atlas';
import {
  BELT_PART_Y,
  BELT_Y,
  BIN,
  DIE_X,
  DIVIDER_W,
  FUSE_Y,
  PRESS,
  SEGMENT_W,
  SEGMENTS,
  segmentX,
  slotX,
} from './layout';

/** 벨트가 나르는 빠르기 도트/초 */
const SPEED = 300;
/** 소자가 도착하기 이만큼 전부터 찍기 시작 s */
const STAMP_LEAD = 1.1;

const BODY: Record<PartDef['type'], string> = {
  battery: 'batt',
  resistor: 'res',
  unknown: 'unknown',
  bulb: 'bulb_dark',
  switch: 'sw_open',
  rheostat: 'rheo',
  ammeter: 'meter',
  galvanometer: 'meter',
  voltmeter: 'meter',
  capacitor: 'cap',
  terminal: 'unknown',
};

/** 벨트 위·손에 든 소자 그림(놓기 전 모습) */
export function partSprite(atlas: Atlas, def: PartDef, vertical = false): Container {
  const root = new Container();
  const v = vertical ? 'v_' : '';
  root.addChild(atlas.sprite(v + BODY[def.type]));
  const skirt = `${v}skirt_${def.R}`;
  if (def.type === 'resistor' && atlas.has(skirt)) root.addChild(atlas.sprite(skirt));
  if (def.type === 'battery' && !vertical) root.scale.x = -1;
  return root;
}

/** 타들어 가는 퓨즈. (0, 0)이 줄의 가운데 */
export class FuseView {
  readonly root = new Container();
  private readonly cord = new Graphics();
  private readonly head: Sprite;
  private t = 0;

  constructor(private readonly atlas: Atlas) {
    this.head = atlas.sprite('fuse_head');
    this.root.addChild(this.cord, this.head);
  }

  update(left: number, dt: number): void {
    this.t += dt;
    const urgent = left < 0.3;
    const len = Math.max(0, Math.round(76 * left));
    const g = this.cord.clear();
    for (const x of [-41, 39]) {
      g.rect(x, -1, 2, 6).fill(0x5e5c5a);
      g.rect(x, -1, 1, 1).fill(0xc8c4bd);
    }
    const colors = [0x282420, 0x7c7264, 0x564e44, 0x3a342e];
    colors.forEach((c, i) => g.rect(-38, i, len, 1).fill(c));
    for (let x = 0; x < len; x += 4) g.rect(-38 + x, 1, 1, 2).fill(0x9a8e7c);
    this.atlas.show(this.head, urgent ? 'fuse_head_urgent' : 'fuse_head', Math.floor(this.t * 14));
    this.head.position.set(-38 + len, 0);
  }
}

interface ItemView {
  item: BeltItem;
  vertical: boolean;
  root: Container;
  hot: Container;
  heat: number;
  fuse: FuseView;
  x: number;
}

/** 버리기 통, 5구간 벨트, 소자 찍는 기계 */
export class BeltView {
  readonly root = new Container();
  /** 조명 위(퓨즈 불꽃, 폭발) */
  readonly glow = new Container();
  private readonly tiles: { sprite: Sprite; segment: number }[] = [];
  private readonly itemLayer = new Container();
  private readonly fuseLayer = new Container();
  private readonly fxLayer = new Container();
  private readonly items = new Map<string, ItemView>();
  private readonly die: Sprite;
  private readonly billet = new Graphics();
  private readonly lamp: Sprite;
  /** 경고등의 밝기 0..1 */
  private glare = 0;
  private readonly sparks = new Graphics();
  private readonly fx: { sprite: Sprite; t: number }[] = [];
  private readonly falling: { root: Container; t: number; x: number; y: number }[] = [];
  private preview: { vertical: boolean; root: Container } | null = null;
  private readonly bin: Sprite;
  /** 충전 중인 표시등 */
  private readonly charging: Sprite;
  private refused = 0;
  private run = 0;
  private sparkT = 9;

  constructor(
    private readonly atlas: Atlas,
    private readonly session: GameSession,
  ) {
    const press = new Container();
    press.position.set(PRESS.x, PRESS.y);
    const tile = (x: number, segment: number) => {
      const s = atlas.sprite('belt', x, BELT_Y);
      s.tint = 0x808080;
      this.tiles.push({ sprite: s, segment });
      this.root.addChild(s);
    };
    for (let t = 0; t < 3; t++) tile(segmentX(SEGMENTS) + DIVIDER_W + t * 48, SEGMENTS);
    for (let k = 0; k < SEGMENTS; k++) {
      for (let t = 0; t < SEGMENT_W / 48; t++) tile(segmentX(k) + DIVIDER_W + t * 48, k);
    }
    for (let k = 0; k <= SEGMENTS; k++) {
      const d = atlas.sprite('belt_divider', segmentX(k), BELT_Y);
      d.tint = 0x808080;
      this.root.addChild(d);
    }
    // 벨트 아래쪽 단은 더 어둡게
    this.root.addChild(
      new Graphics()
        .rect(BIN.x + BIN.w, BELT_Y + 30, 1106, 20)
        .fill({ color: 0x080809, alpha: 0.6 }),
    );
    const bin = (this.bin = atlas.sprite('bin', BIN.x, BIN.y));
    bin.tint = 0x9a9a9a;
    this.charging = new Sprite();
    this.charging.position.copyFrom(bin.position);
    this.charging.tint = bin.tint;
    this.charging.visible = false;
    this.root.addChild(bin, this.charging, this.itemLayer);
    const frame = atlas.sprite('press_frame');
    this.die = atlas.sprite('press_die', PRESS.dieX, PRESS.dieY);
    const flaps = atlas.sprite('press_flaps', 4, 52);
    for (const s of [frame, this.die, flaps]) s.tint = 0x8c8c8c;
    this.root.addChild(this.billet);
    press.addChild(frame, this.die, flaps);
    this.root.addChild(press);
    // 등은 조명 위에 그려 켜졌을 때 제 밝기로 보인다.
    this.lamp = atlas.sprite('press_lamp', PRESS.x + 148, PRESS.y - 2);
    this.glow.addChild(this.lamp);
    this.glow.addChild(this.fuseLayer, this.sparks, this.fxLayer);
  }

  /** 정전에는 퓨즈 불꽃도 아주 약하게만 보인다 */
  setDark(level: number): void {
    this.fuseLayer.alpha = 1 - 0.85 * level;
  }

  /** 도트 좌표에 있는 벨트 소자 */
  itemAt(x: number, y: number): BeltItem | null {
    if (y < FUSE_Y - 12) return null;
    for (const v of this.items.values()) if (Math.abs(x - v.x) < 60) return v.item;
    return null;
  }

  positionOf(id: string): number | null {
    return this.items.get(id)?.x ?? null;
  }

  /** 찍는 기계 위인가(누르면 다음 부품이 바로 온다) */
  overPress(x: number, y: number): boolean {
    return x > PRESS.x && y > PRESS.y - 4;
  }

  overBin(x: number, y: number): boolean {
    return x < BIN.x + BIN.w + 12 && y > BIN.y - 16;
  }

  explode(id: string): void {
    const v = this.items.get(id);
    this.explodeAt(v?.x ?? slotX(0), BELT_PART_Y - 8);
    if (!v) return;
    for (const c of [v.root, v.hot, v.fuse.root]) c.destroy({ children: true });
    this.items.delete(id);
  }

  explodeAt(x: number, y: number): void {
    const sprite = this.atlas.sprite('explode', x, y);
    this.fxLayer.addChild(sprite);
    this.fx.push({ sprite, t: 0 });
  }

  /** 용량이 없어 거절: 표시등이 모두 붉게 깜빡인다 */
  refuse(): void {
    this.refused = 0.8;
  }

  /** 버리기 통의 표시등(아케이드, D35) */
  private slots(dt: number): void {
    const left = this.session.arcade?.slots;
    if (left === undefined) return;
    this.refused = Math.max(0, this.refused - dt);
    this.charging.visible = false;
    const all = this.session.arcade!.config.slots.max;
    const full = Math.floor(left + 1e-9);
    if (this.refused > 0) {
      this.atlas.show(this.bin, 'trash_empty', Math.floor((0.8 - this.refused) * 12));
      return;
    }
    this.atlas.show(this.bin, 'trash_count', all - full);
    if (full >= all) return;
    // 다음 등이 켜진 그림을 옅게 겹쳐, 유리 모양 그대로 숨 쉬듯 차오르게 한다.
    this.atlas.show(this.charging, 'trash_count', all - 1 - full);
    this.charging.visible = true;
    this.charging.alpha = (0.12 + 0.6 * (left - full)) * (0.7 + 0.3 * Math.sin(this.run * 4));
  }

  /** 버린 소자가 통 속으로 돌며 떨어진다 */
  drop(def: PartDef): void {
    const root = partSprite(this.atlas, def);
    this.itemLayer.addChild(root);
    this.falling.push({ root, t: 0, x: BIN.x + BIN.w / 2, y: BIN.y + 34 });
  }

  /** 소자 그림과, 막 찍혀 나와 달궈진 덧그림 */
  private bodies(def: PartDef, vertical: boolean): { root: Container; hot: Container } {
    const root = partSprite(this.atlas, def, vertical);
    root.tint = 0xcccccc;
    const hot = partSprite(this.atlas, def, vertical);
    hot.tint = 0xff8030;
    hot.children.forEach((c) => (c.blendMode = 'add'));
    this.itemLayer.addChild(root, hot);
    return { root, hot };
  }

  /** running이 false면(멈춤·끝남) 벨트는 서고 터지던 것만 마저 보인다 */
  update(dt: number, running: boolean): void {
    this.effects(dt);
    this.slots(dt);
    const conveyor = this.session.hands?.conveyor;
    if (!conveyor || !running) return;
    const belt = conveyor.belt;
    const vertical = this.session.hands!.orient === 'v';
    this.run += dt;
    const live = new Set<string>();
    const moving = new Array<boolean>(SEGMENTS + 1).fill(false);
    belt.forEach((item, i) => {
      live.add(item.id);
      let v = this.items.get(item.id);
      if (!v) {
        const fuse = new FuseView(this.atlas);
        this.fuseLayer.addChild(fuse.root);
        v = { item, vertical, ...this.bodies(item.def, vertical), heat: 0.8, fuse, x: DIE_X };
        this.items.set(item.id, v);
      } else if (v.vertical !== vertical) {
        for (const c of [v.root, v.hot]) c.destroy({ children: true });
        Object.assign(v, { vertical, ...this.bodies(item.def, vertical) });
      }
      const goal = slotX(Math.min(i, BELT_SLOTS - 1));
      if (v.x > goal) {
        const from = v.x;
        v.x = Math.max(goal, v.x - SPEED * dt);
        for (let k = 0; k <= SEGMENTS; k++) {
          const lo = segmentX(k) + DIVIDER_W;
          if (v.x - 40 < lo + SEGMENT_W && from + 40 > lo) moving[k] = true;
        }
      }
      const x = Math.round(v.x);
      v.root.position.set(x, BELT_PART_Y);
      v.hot.position.set(x, BELT_PART_Y);
      v.heat = Math.max(0, v.heat - dt * 0.9);
      v.hot.alpha = v.heat;
      v.hot.visible = v.heat > 0;
      v.fuse.root.position.set(x, FUSE_Y);
      v.fuse.update(item.fuseLeft / item.fuseTotal, dt);
    });
    for (const [id, v] of this.items) {
      if (live.has(id)) continue;
      for (const c of [v.root, v.hot, v.fuse.root]) c.destroy({ children: true });
      this.items.delete(id);
    }
    const frame = Math.floor(this.run * 36);
    for (const t of this.tiles) this.atlas.show(t.sprite, 'belt', moving[t.segment] ? frame : 0);
    this.stamp(dt, moving[SEGMENTS]!);
  }

  /** 쇳조각이 들어오고 → 다이가 내려찍고 → 달궈진 소자가 남는다 */
  private stamp(dt: number, feeding: boolean): void {
    const conveyor = this.session.hands!.conveyor;
    const left = conveyor.next ? conveyor.ticksToNext / 60 : Infinity;
    const t = STAMP_LEAD - left;
    const g = this.billet.clear();
    let die = 0;
    if (t > 0) {
      if (t < 0.62) {
        const x = Math.round(1272 - (1272 - DIE_X) * Math.min(1, t / 0.4));
        g.rect(x - 17, 681, 34, 9).fill(0x222121);
        g.rect(x - 16, 682, 32, 7).fill(0x8a8680);
        g.rect(x - 16, 682, 32, 2).fill(0xb8b4aa);
      }
      if (t > 0.5) {
        const d = t - 0.5;
        die = d < 0.12 ? (d / 0.12) ** 2 * 32 : d < 0.22 ? 32 : Math.max(0, 32 - (d - 0.22) * 90);
      }
      const vertical = this.session.hands!.orient === 'v';
      if (t >= 0.62 && this.preview?.vertical !== vertical) {
        if (this.preview) this.preview.root.destroy({ children: true });
        else this.sparkT = 0;
        this.preview = { vertical, root: partSprite(this.atlas, conveyor.next!, vertical) };
        this.preview.root.position.set(DIE_X, BELT_PART_Y);
        this.preview.root.tint = 0xffb070;
        this.itemLayer.addChild(this.preview.root);
      }
    } else if (this.preview) {
      this.preview.root.destroy({ children: true });
      this.preview = null;
    }
    this.die.y = PRESS.dieY + Math.round(die);
    // 찍는 동안 켜졌다 꺼지기를 되풀이한다. 실제 등처럼 서서히 밝아지고 서서히 식는다.
    const on = (t > 0.2 || feeding) && (this.run * 2.2) % 1 < 0.5;
    this.glare = Math.max(0, Math.min(1, this.glare + (on ? dt * 9 : -dt * 5)));
    this.atlas.show(this.lamp, 'press_lamp', Math.round(this.glare * 5));
    this.lamp.visible = this.glare > 0.05;
    this.sparkT += dt;
    this.sparks.clear();
    if (this.sparkT < 0.45) {
      for (let i = 0; i < 14; i++) {
        const dir = i % 2 ? 1 : -1;
        const vx = dir * (60 + ((i * 37) % 90));
        const vy = -40 - ((i * 53) % 120);
        const st = this.sparkT;
        const x = DIE_X + dir * 40 + vx * st;
        const y = 682 + vy * st + 260 * st * st;
        this.sparks
          .rect(Math.round(x), Math.round(y), 2, 1)
          .fill(st < 0.2 ? 0xfff4c4 : i % 3 ? 0xffba46 : 0xb05018);
      }
    }
  }

  private effects(dt: number): void {
    for (let i = this.fx.length - 1; i >= 0; i--) {
      const f = this.fx[i]!;
      f.t += dt;
      const n = Math.floor(f.t * 16);
      if (n >= this.atlas.get('explode').tex.length) {
        f.sprite.destroy();
        this.fx.splice(i, 1);
      } else this.atlas.show(f.sprite, 'explode', n);
    }
    for (let i = this.falling.length - 1; i >= 0; i--) {
      const f = this.falling[i]!;
      f.t += dt;
      const k = 1 - f.t / 0.6;
      if (k <= 0) {
        f.root.destroy({ children: true });
        this.falling.splice(i, 1);
        continue;
      }
      f.root.position.set(f.x, f.y);
      f.root.rotation = f.t * 9;
      f.root.scale.set(0.7 * k);
      f.root.alpha = Math.min(1, k * 1.6);
    }
  }
}
