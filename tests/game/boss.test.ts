import { describe, expect, it } from 'vitest';
import raw from '../../content/arcade.json';
import boss1 from '../../content/boss/1-B.json';
import boss2 from '../../content/boss/2-B.json';
import { closeOrder } from '../../src/game/arcade/orders';
import {
  arcadeStage,
  GameSession,
  toPartSpec,
  type ArcadeConfig,
  type ArcadeEvent,
  type BossDef,
  type Cell,
  type Order,
} from '../../src/game';

const config = raw as ArcadeConfig;
const NEAR: Cell[] = [[1, 0], [-1, 0], [0, 1], [0, -1]]; // prettier-ignore
const at = ([x, y]: Cell, dx: number): Cell => [x + dx, y];

/** 주문을 스스로 푸는 손. 판에 바로 놓는다(집고 놓는 조작은 다른 검사에서 본다) */
class Solver {
  /** flip: 둘째 단자를 어느 쪽부터 이을지. 자리마다 막히지 않는 쪽이 다르다 */
  constructor(
    private readonly s: GameSession,
    private readonly flip: boolean,
  ) {}

  private get b() {
    return this.s.board;
  }

  private route(from: Cell[], goal: Cell[], ban: Cell[] = []): Cell[] | null {
    const k = (c: Cell) => this.b.key(...c);
    const goals = new Set(goal.map(k));
    const back = new Map<number, Cell | null>(from.map((c) => [k(c), null]));
    const no = new Set(ban.map(k));
    const queue = [...from];
    while (queue.length) {
      const c = queue.shift()!;
      if (goals.has(k(c))) {
        const path: Cell[] = [];
        for (let p: Cell | null = c; p; p = back.get(k(p))!) path.unshift(p);
        return path;
      }
      for (const [dx, dy] of NEAR) {
        const n: Cell = [c[0] + dx, c[1] + dy];
        if (!this.b.inBoard(...n) || back.has(k(n)) || no.has(k(n))) continue;
        if (!goals.has(k(n)) && !this.b.isEmpty(...n)) continue;
        back.set(k(n), c);
        queue.push(n);
      }
    }
    return null;
  }

  private draw(path: Cell[]): void {
    for (let i = 1; i < path.length; i++) this.b.drawSegment(path[i - 1]!, path[i]!, 99);
  }

  /** 길의 곧은 빈 칸에 저항을 끼우고 도선을 그린다. 저항으로 나뉜 도선 토막들을 돌려준다 */
  private lay(path: Cell[], ohms: number[], room = 1): Cell[][] | null {
    const left = [...ohms];
    const nets: Cell[][] = [[path[0]!]];
    let last = 0;
    for (let i = 1; i < path.length; i++) {
      const [a, c, d] = [path[i - 1]!, path[i]!, path[i + 1]];
      const straight = !!d && (a[0] === d[0] || a[1] === d[1]);
      if (
        left.length &&
        straight &&
        i - last > room &&
        i < path.length - 1 - room &&
        this.b.isEmpty(...c)
      ) {
        const def = { type: 'resistor', R: left.shift()!, P: 5 } as const;
        const id = `T${this.s.tick}_${c.join('_')}`;
        this.b.place(toPartSpec(def, id, c[0], c[1], a[1] === d[1] ? 0 : 90));
        nets.push([]);
        last = i;
      } else nets.at(-1)!.push(c);
    }
    if (left.length) return null;
    this.draw(path);
    return nets;
  }

  /** 전지와 단자를 한 고리로. [전지 오른쪽 토막들, 왼쪽 토막] */
  private ring(o: Order, ohms: number[]): [Cell[][], Cell[]] | null {
    const p = this.s.arcade!.powers[0]!.cell;
    const t = o.cells[0]!;
    // 같은 변에 있으면 서로 다른 쪽끼리 이어야 도선이 엇갈리지 않는다.
    const k = p[1] === t[1] ? -1 : 1;
    const one = this.route([at(p, 1)], [at(t, k)], [at(p, -1), at(t, -k)]);
    // 다른 갈래를 이을 쪽의 도선이 길어지게 저항을 둔다: 전압은 전지 옆, 나머지는 단자 옆.
    if (!one) return null;
    const far = o.recipe === 'voltage';
    const nets = this.lay(far ? [p, ...one, t] : [t, ...[...one].reverse(), p], ohms);
    if (!nets) return null;
    if (!far) nets.reverse();
    const two = this.route([at(p, -1)], [at(t, -k)]);
    if (!two) return null;
    this.draw([p, ...two, t]);
    return [nets, two];
  }

  /** 두 토막 사이를 저항으로 잇는다 */
  private across(a: Cell[], b: Cell[], ohms: number[]): boolean {
    const wire = (c: Cell) => !!this.b.wireSides(...c) && !this.b.partAtCell(...c);
    const [from, to] = [a.filter(wire), b.filter(wire)];
    for (const f of from) {
      for (const t of to) {
        const path = this.route([f], [t]);
        if (path && path.length > 2 && this.lay(path, ohms, 0)) return true;
      }
    }
    return false;
  }

  private balance(o: Order): boolean {
    const [x, y] = o.cells[0]!;
    [
      [-1, -1],
      [-1, 1],
      [1, -1],
      [1, 1],
    ].forEach(([dx, dy], i) => {
      const def = { type: 'resistor', R: o.needs[i]!, P: 5 } as const;
      const c: Cell = [x + dx!, y + dy!];
      this.b.place(toPartSpec(def, `T${this.s.tick}_${i}`, c[0], c[1], 90));
    });
    this.draw([[x - 1, y], [x, y], [x + 1, y]]); // prettier-ignore
    for (const d of [-1, 1]) {
      this.draw([[x - 1, y], [x - 1, y + d], [x - 1, y + 2 * d], [x, y + 2 * d], [x + 1, y + 2 * d], [x + 1, y + d], [x + 1, y]]); // prettier-ignore
    }
    const p = this.s.arcade!.powers[0]!.cell;
    const rail = (d: number): Cell[] => [-1, 0, 1].map((k): Cell => [x + k, y + 2 * d]);
    const one = this.route([at(p, -1)], rail(-1), [at(p, 1)]);
    if (one) this.draw([p, ...one]);
    const two = this.route([at(p, 1)], rail(1));
    if (two) this.draw([p, ...two]);
    return !!one && !!two;
  }

  solve(orders: Order[]): boolean {
    const [o, other] = orders as [Order, Order?];
    if (o.recipe === 'balance') return this.balance(o);
    if (o.probes) {
      const [p, q] = o.cells as [Cell, Cell];
      const path = this.route([p], [q]);
      if (!path) return false;
      const split = o.recipe === 'series' ? 2 : o.recipe === 'parallel' ? 1 : 2;
      const nets = this.lay(path, o.needs.slice(0, split));
      if (!nets) return false;
      return o.recipe === 'series' || this.across(nets.at(-2)!, nets.at(-1)!, [o.needs.at(-1)!]);
    }
    const ring = this.ring(o, o.recipe === 'voltage' ? [o.needs[0]!] : o.needs);
    if (!ring) return false;
    const [nets, back] = ring;
    if (o.recipe === 'voltage') return this.across(nets.at(-1)!, back, [o.needs[1]!]);
    if (!other) return true;
    const t = other.cells[0]!;
    const side = this.flip ? -1 : 1;
    const wires = (net: Cell[]) =>
      net.filter((c) => !!this.b.wireSides(...c) && !this.b.partAtCell(...c));
    const a = this.route([at(t, side)], wires(back), [at(t, -side)]);
    if (!a || !this.lay([t, ...a], other.needs, 0)) return false;
    const c = this.route([at(t, -side)], wires(nets[0]!));
    if (c) this.draw([t, ...c]);
    return !!c;
  }
}

function play(def: BossDef, seed: number, flip: boolean) {
  const s = new GameSession(arcadeStage(config, 'x'), { seed, mode: 'arcade', arcade: config, boss: def }); // prettier-ignore
  const seen: ArcadeEvent[] = [];
  const run = (ticks: number) => {
    for (let i = 0; i < ticks; i++) {
      // 벨트는 이 검사에서 보지 않는다.
      for (const item of [...s.arcade!.conveyor.belt]) s.arcade!.conveyor.take(item.id);
      s.advance();
      for (const e of s.drainEvents()) if (e.type === 'arcade') seen.push(e.event);
    }
  };
  for (let step = 0; step < def.steps.length; step++) {
    for (let i = 0; i < 300 && !s.arcade!.orders.length; i++) run(1);
    const { orders } = s.arcade!;
    if (orders.length !== def.steps[step]!.orders.length) return null;
    if (!new Solver(s, flip).solve([...orders])) return null;
    run(150);
    if (s.arcade!.step !== step + 1) return null;
    if (!s.finished && s.board.partList.some((p) => !p.fixed)) return null;
  }
  return { s, seen };
}

describe('챕터 보스', () => {
  it.each([
    ['1-B', boss1 as BossDef],
    ['2-B', boss2 as BossDef],
  ])('%s: 모든 단계를 이어서 풀면 별 셋으로 이긴다', (_, def) => {
    // 자동으로 긋는 도선이 막히지 않는 자리 배치를 찾는다.
    let done: ReturnType<typeof play> = null;
    for (let i = 2; i < 4000 && !done; i++) done = play(def, i >> 1, i % 2 === 1);
    expect(done).not.toBeNull();
    const { s, seen } = done!;
    expect(s.arcade!.status).toBe('cleared');
    const win = seen.find((e) => e.type === 'win');
    expect(win).toMatchObject({ result: { stars: 3 } });
    expect(seen.filter((e) => e.type === 'clear')).toHaveLength(def.steps.length);
    expect(seen.some((e) => e.type === 'blackout')).toBe(def.steps.some((x) => x.dark));
  });

  it('터져도 바로 끝나지 않고 게이지가 오르며, 가득 차면 끝난다', () => {
    const s = new GameSession(arcadeStage(config), { seed: 1, mode: 'arcade', arcade: config, boss: boss1 as BossDef }); // prettier-ignore
    s.run(60 * 37);
    expect(s.finished).toBe(false);
    expect(s.arcade!.gauge).toBeCloseTo(0.35, 5);
    s.run(60 * 16);
    expect(s.arcade!.status).toBe('over');
  });

  describe('판이 가득 차도 주문이 사라진 채로 멈추지 않는다', () => {
    /** 2-B의 한 단계만 하는 판. 벨트는 비워 둔다 */
    const only = (def: BossDef, step: number) => {
      const s = new GameSession(arcadeStage(config), { seed: 1, mode: 'arcade', arcade: config, boss: { ...def, steps: [def.steps[step]!, def.steps[step]!] } }); // prettier-ignore
      const run = (ticks: number) => {
        for (let i = 0; i < ticks; i++) {
          for (const item of [...s.arcade!.conveyor.belt]) s.arcade!.conveyor.take(item.id);
          s.advance();
        }
      };
      let seq = 0;
      const fill = () => {
        for (let y = 0; y < s.board.height; y++) {
          for (let x = y % 2; x < s.board.width; x += 2) {
            const def = { type: 'resistor', R: 10, P: 5 } as const;
            if (s.board.isEmpty(x, y)) s.board.place(toPartSpec(def, `X${seq++}`, x, y));
          }
        }
      };
      return { s, run, fill };
    };

    it('마감을 놓치면 검류계와 놓은 소자는 그대로이고 시간만 다시 센다', () => {
      const def = boss2 as BossDef;
      const { s, run, fill } = only(def, 2);
      run(1);
      fill();
      const [order] = s.arcade!.orders;
      const parts = s.board.partList.map((p) => p.spec.id);
      run(60 * def.deadline);
      expect(s.arcade!.gauge).toBeCloseTo(0.2, 5);
      expect(s.arcade!.orders).toEqual([order]);
      expect(order!.left).toBeGreaterThan(60 * def.deadline - 60);
      expect(s.board.partList.map((p) => p.spec.id)).toEqual(parts);
      run(60 * def.deadline * 4);
      expect(s.arcade!.status).toBe('over');
    });

    it.each([
      ['검류계', boss2 as BossDef, 2],
      ['측정 단자', boss1 as BossDef, 2],
    ])('%s: 새 주문을 꽂을 자리가 없으면 남은 소자를 치우고 꽂는다', (_, def, step) => {
      const { s, run, fill } = only(def, step);
      run(1);
      const { arcade } = s;
      const first = arcade!.orders[0]!;
      // 첫 주문을 마친 것처럼 거두고, 남은 소자로 판을 채운다.
      closeOrder(first, s.board);
      fill();
      arcade!.orders.length = 0;
      (arcade as unknown as { waiting: unknown[] }).waiting = [first];
      run(120);
      expect(arcade!.orders).toHaveLength(1);
    });

    it('전원 단자가 다 닳아도 같은 단계의 전압으로 하나만 다시 생긴다', () => {
      const { s, run, fill } = only(boss2 as BossDef, 2);
      run(1);
      const rules = s.arcade as unknown as { dead: string[] };
      rules.dead = [s.arcade!.powers[0]!.id];
      run(1);
      fill();
      run(60 * 6);
      expect(s.arcade!.powers).toHaveLength(1);
      expect(s.arcade!.powers[0]!.emf).toBe(6);
    });
  });

  it('버리기 횟수를 세지 않는다', () => {
    const s = new GameSession(arcadeStage(config), { seed: 1, mode: 'arcade', arcade: config, boss: boss1 as BossDef }); // prettier-ignore
    for (let i = 0; i < 5; i++) {
      s.input({ type: 'hurry' });
      s.run(60);
      s.input({ type: 'pick', item: s.arcade!.conveyor.belt[0]!.id });
      s.input({ type: 'discard' });
      s.advance();
    }
    expect(s.arcade!.canEdit).toBe(true);
    expect(s.drainEvents().filter((e) => e.type === 'rejected')).toEqual([]);
  });
});
