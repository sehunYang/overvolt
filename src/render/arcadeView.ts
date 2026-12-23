import { Container, Graphics, Sprite } from 'pixi.js';
import type { ArcadeRules, Cell, ClearedCircuit, Tile } from '../game';
import { Battery, type Circuit, type PartKind, type PartSpec } from '../sim';
import type { Atlas } from './atlas';
import type { BoardView } from './boardView';
import { CELL } from './layout';

const TILE = { bonus: 'bonus', forbidden: 'forbidden', hot: 'hotplate' } as const;
/** 사라지는 소자의 그림과 흩어지는 움직임 */
const BODY: Partial<Record<PartKind, string>> = {
  resistor: 'res',
  bulb: 'bulb_l1',
  rheostat: 'rheo',
  switch: 'sw_closed',
  ammeter: 'meter',
  voltmeter: 'meter',
  galvanometer: 'meter',
};

/** 클리어 연출의 시간표(s): 빛이 한 바퀴 → 소자가 연달아 흩어짐 → 도선이 사라짐 */
const RUN = 0.45;
const POP_GAP = 0.06;
const FADE = 0.45;

interface Shot {
  sprite: Sprite;
  names: string[];
  fps: number;
  t: number;
}

interface Ghost {
  root: Container;
  wires: Graphics;
  cells: { x: number; y: number; sides: string[]; d: number }[];
  parts: { sprite: Sprite; pop: string; at: number }[];
  far: number;
  t: number;
}

const middle = ([x, y]: Cell) => ({ x: x * CELL + 48, y: y * CELL + 48 });

/** 아케이드 판에만 있는 것: 전원·주문·측정 단자, 특수 칸, 클리어 연출 */
export class ArcadeView {
  private readonly live = new Map<string, { sprite: Sprite; t: number }>();
  private readonly used = new Set<string>();
  private readonly shots: Shot[] = [];
  private readonly ghosts: Ghost[] = [];

  constructor(
    private readonly atlas: Atlas,
    private readonly board: BoardView,
    private readonly rules: ArcadeRules,
  ) {}

  /** 한 번 보이고 사라지는 움직임. 여러 개면 이어서 */
  play(names: string[], cell: Cell, layer: Container = this.board.under, fps = 14): void {
    const c = middle(cell);
    const sprite = this.atlas.sprite(names[0]!, c.x, c.y);
    layer.addChild(sprite);
    this.shots.push({ sprite, names: [...names], fps, t: 0 });
  }

  /** 상태로 정해지는 그림. 처음 보이면 born 움직임부터 */
  private keep(
    key: string,
    cell: Cell,
    layer: Container,
    draw: (t: number, sprite: Sprite) => void,
    dt: number,
  ): void {
    let v = this.live.get(key);
    if (!v) {
      const c = middle(cell);
      const sprite = new Sprite();
      sprite.position.set(c.x, c.y);
      layer.addChild(sprite);
      this.live.set(key, (v = { sprite, t: 0 }));
    }
    this.used.add(key);
    draw(v.t, v.sprite);
    v.t += dt;
  }

  /** 처음에는 born을 한 번, 그 뒤 loop를 되풀이. frame을 주면 그 장에 멈춘다 */
  private show(s: Sprite, t: number, born: string, loop: string, frame?: number): void {
    const n = this.atlas.get(born).tex.length;
    const i = Math.floor(t * 14);
    if (i < n) this.atlas.show(s, born, i);
    else this.atlas.show(s, loop, frame ?? Math.floor(t * 10));
  }

  update(circuit: Circuit, flows: (cell: Cell) => boolean, dt: number): void {
    const { under, over } = this.board;
    this.used.clear();
    for (const p of this.rules.powers) {
      const b = circuit.get(p.id);
      const charge = b instanceof Battery ? b.charge : 1;
      const lamps = Math.max(0, Math.min(5, Math.ceil(charge * 5 - 1e-6)));
      const draw = (t: number, s: Sprite) => {
        this.show(s, t, 'power_appear', 'power_gauge', lamps);
        // 한 칸 남으면 붉은 등이 깜빡인다
        if (lamps === 1 && Math.floor(t * 4) % 2) this.atlas.show(s, 'power_gauge', 0);
      };
      this.keep(p.id, p.cell, under, draw, dt);
    }
    for (const o of this.rules.orders) {
      const left = o.left / o.total;
      if (o.probes) {
        const live = o.value !== null ? 'probe_live' : 'probe_idle';
        o.cells.forEach((c, i) =>
          this.keep(`${o.id}.${i}`, c, over, (t, s) => this.show(s, t, 'probe_appear', live), dt),
        );
        continue;
      }
      const draw = (t: number, s: Sprite) => {
        const urgent = left < 0.12;
        this.show(
          s,
          t,
          'order_arrive',
          urgent ? 'order_urgent' : 'order_timer',
          urgent ? undefined : Math.min(10, Math.round((1 - left) * 10)),
        );
      };
      this.keep(String(o.id), o.cells[0]!, under, draw, dt);
    }
    for (const t of this.rules.tiles) this.tile(t, flows(t.cell), dt);
    for (const [key, v] of this.live) {
      if (this.used.has(key)) continue;
      v.sprite.destroy();
      this.live.delete(key);
    }
    this.advance(dt);
  }

  private tile(t: Tile, flow: boolean, dt: number): void {
    const { under, over } = this.board;
    const name = TILE[t.kind];
    if (t.warn > 0) {
      const warn = t.kind === 'bonus' ? 'bonus_warn' : 'special_warn';
      const at = 1 - t.warn / 120;
      this.keep(
        `${t.id}w`,
        t.cell,
        over,
        (_, s) => this.atlas.show(s, warn, Math.min(15, Math.floor(at * 16))),
        dt,
      );
      return;
    }
    const loop = t.kind === 'bonus' && flow ? 'bonus_flow' : `${name}_idle`;
    this.keep(`${t.id}`, t.cell, under, (at, s) => this.show(s, at, `${name}_appear`, loop), dt);
    const spent = Math.min(10, Math.floor((1 - t.left / t.total) * 11));
    this.keep(`${t.id}l`, t.cell, over, (_, s) => this.atlas.show(s, 'life_bar', spent), dt);
  }

  tileOff(t: Tile): void {
    if (t.warn <= 0) this.play([`${TILE[t.kind]}_vanish`], t.cell);
  }

  clear(c: ClearedCircuit): void {
    for (const o of c.orders) {
      if (o.probes) for (const cell of o.cells) this.play(['probe_ok', 'probe_vanish'], cell);
      else this.play(['order_done'], o.cells[0]!);
    }
    for (const id of c.batteries) {
      const p = this.rules.powers.find((q) => q.id === id);
      if (p) this.play(['power_recharge'], p.cell);
    }
    if (c.bonus) this.play(['bonus_award'], c.bonus);
    this.ghosts.push(this.ghost(c));
  }

  /** 사라진 회로를 빛나는 채로 잠깐 남겨 두고 흩뜨린다. 판은 이미 비어 있어 바로 쓸 수 있다 */
  private ghost(c: ClearedCircuit): Ghost {
    const root = new Container();
    const wires = new Graphics();
    root.addChild(wires);
    this.board.shine.addChild(root);
    const dist = this.walk(c);
    const far = Math.max(1, ...dist.values());
    const at = (x: number, y: number) => dist.get(`${x},${y}`) ?? far;
    const parts = [...c.parts]
      .sort((a, b) => at(a.x, a.y) - at(b.x, b.y))
      .map((p: PartSpec, i) => {
        const name = (p.orient === 'v' ? 'v_' : '') + (BODY[p.kind] ?? 'res');
        const m = middle([p.x, p.y]);
        const sprite = this.atlas.sprite(name, m.x, m.y);
        root.addChild(sprite);
        return { sprite, pop: `pop_${name}`, at: RUN + POP_GAP * i };
      });
    const cells = c.wires.map((w) => ({ ...w, d: at(w.x, w.y) }));
    return { root, wires, cells, parts, far, t: 0 };
  }

  /** 전원(저항 주문은 첫 단자)에서 회로를 따라 잰 칸 거리 */
  private walk(c: ClearedCircuit): Map<string, number> {
    const cells = new Set([...c.wires, ...c.parts].map(({ x, y }) => `${x},${y}`));
    const power = this.rules.powers.find((p) => c.batteries.includes(p.id));
    const from = power?.cell ?? c.orders[0]!.cells[0]!;
    const dist = new Map([[from.join(), 0]]);
    const queue: Cell[] = [from];
    while (queue.length) {
      const [x, y] = queue.shift()!;
      const d = dist.get(`${x},${y}`)!;
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        const k = `${x + dx},${y + dy}`;
        if (!cells.has(k) || dist.has(k)) continue;
        dist.set(k, d + 1);
        queue.push([x + dx, y + dy]);
      }
    }
    return dist;
  }

  private advance(dt: number): void {
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i]!;
      const n = Math.floor(s.t * s.fps);
      s.t += dt;
      if (n < this.atlas.get(s.names[0]!).tex.length) {
        this.atlas.show(s.sprite, s.names[0]!, n);
        continue;
      }
      s.names.shift();
      s.t = 0;
      if (s.names.length) this.atlas.show(s.sprite, s.names[0]!, 0);
      else {
        s.sprite.destroy();
        this.shots.splice(i, 1);
      }
    }
    for (let i = this.ghosts.length - 1; i >= 0; i--) {
      const g = this.ghosts[i]!;
      g.t += dt;
      if (this.drawGhost(g)) continue;
      g.root.destroy({ children: true });
      this.ghosts.splice(i, 1);
    }
  }

  /** 아직 보일 것이 남았으면 true */
  private drawGhost(g: Ghost): boolean {
    const last = RUN + POP_GAP * g.parts.length;
    const fade = Math.max(0, Math.min(1, 1 - (g.t - last) / FADE));
    const head = (g.t / RUN) * (g.far + 2);
    g.wires.clear();
    if (fade > 0) {
      for (const c of g.cells) {
        const m = middle([c.x, c.y]);
        const near = head - c.d;
        const color = near < 0 ? 0xd9a240 : near < 2 ? 0xfffbe9 : 0xf6e3a6;
        for (const side of c.sides) {
          if (side === 'L') g.wires.rect(m.x - 48, m.y - 2, 48, 5);
          else if (side === 'R') g.wires.rect(m.x, m.y - 2, 48, 5);
          else if (side === 'T') g.wires.rect(m.x - 2, m.y - 48, 5, 48);
          else g.wires.rect(m.x - 2, m.y, 5, 48);
        }
        g.wires.fill({ color, alpha: fade });
      }
    }
    let busy = fade > 0;
    for (const p of g.parts) {
      const n = Math.floor((g.t - p.at) * 14);
      if (n < 0) {
        busy = true;
        continue;
      }
      const more = n < this.atlas.get(p.pop).tex.length;
      p.sprite.visible = more;
      if (more) this.atlas.show(p.sprite, p.pop, n);
      busy ||= more;
    }
    return busy;
  }
}
