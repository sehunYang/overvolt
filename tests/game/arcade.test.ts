import { describe, expect, it } from 'vitest';
import raw from '../../content/arcade.json';
import {
  arcadeStage,
  clearScore,
  GameSession,
  replay,
  toPartSpec,
  type ArcadeConfig,
  type ArcadeEvent,
  type Cell,
  type ClearedCircuit,
  type Order,
} from '../../src/game';
import { litRecipe } from '../../src/game/arcade/recipes';
import type { Battery, Side } from '../../src/sim';

const config: ArcadeConfig = raw;
/** 소자가 거의 오지 않아 규칙 하나씩 볼 수 있는 판 */
const quiet = (over: Partial<ArcadeConfig> = {}): ArcadeConfig => ({
  ...config,
  ...over,
  levels: (over.levels ?? config.levels).map((l) => ({ ...l, interval: 1000, fuse: 1000 })),
});
const only = (kind: string, more: Partial<ArcadeConfig> = {}) =>
  quiet({
    levels: [{ interval: 1, fuse: 1, deadline: 60, orders: { [kind]: 1 } }],
    ...more,
  });
const start = (c: ArcadeConfig, seed = 1) =>
  new GameSession(arcadeStage(c), { seed, mode: 'arcade', arcade: c });

const events = (s: GameSession): ArcadeEvent[] =>
  s.drainEvents().flatMap((e) => (e.type === 'arcade' ? [e.event] : []));

const STEP: Record<Side, Cell> = { L: [-1, 0], R: [1, 0], T: [0, -1], B: [0, 1] };

/** from 칸에서 goal 칸까지 빈 칸으로 이어지는 가장 짧은 길(양 끝 포함) */
function route(s: GameSession, from: Cell, goal: Cell, ban: Cell[] = []): Cell[] | null {
  const b = s.board;
  const k = ([x, y]: Cell) => b.key(x, y);
  const back = new Map<number, Cell | null>([[k(from), null]]);
  const banned = new Set(ban.map(k));
  const queue = [from];
  while (queue.length) {
    const c = queue.shift()!;
    if (k(c) === k(goal)) {
      const path: Cell[] = [];
      for (let p: Cell | null = c; p; p = back.get(k(p))!) path.unshift(p);
      return path;
    }
    for (const [dx, dy] of Object.values(STEP)) {
      const n: Cell = [c[0] + dx, c[1] + dy];
      if (!b.inBoard(...n) || back.has(k(n)) || banned.has(k(n))) continue;
      if (k(n) !== k(goal) && !b.isEmpty(...n)) continue;
      back.set(k(n), c);
      queue.push(n);
    }
  }
  return null;
}

function draw(s: GameSession, path: Cell[]): void {
  for (let i = 1; i < path.length; i++) s.board.drawSegment(path[i - 1]!, path[i]!, 99);
}

/** 길의 곧은 곳에 저항을 끼운다 */
function insert(s: GameSession, path: Cell[], ohms: number[]): boolean {
  const left = [...ohms];
  for (let i = 1; i < path.length - 1 && left.length; i++) {
    const [a, c, b] = [path[i - 1]!, path[i]!, path[i + 1]!];
    const flat = a[1] === b[1];
    if (!flat && a[0] !== b[0]) continue;
    if (!s.board.isEmpty(...c)) continue;
    const def = { type: 'resistor', R: left.pop()!, P: 5 } as const;
    s.board.place(toPartSpec(def, `T${c.join('_')}`, c[0], c[1], flat ? 0 : 90));
  }
  return left.length === 0;
}

const side = ([x, y]: Cell, d: Side): Cell => [x + STEP[d][0], y + STEP[d][1]];

/** 전지와 주문 단자를 한 고리로 잇는다(저항은 전지의 한쪽에) */
function ring(s: GameSession, order: Order, ohms: number[]): boolean {
  const p = s.arcade!.powers[0]!.cell;
  const o = order.cells[0]!;
  const one = route(s, side(p, 'R'), side(o, 'R'), [side(p, 'L'), side(o, 'L')]);
  if (!one || !insert(s, one, ohms)) return false;
  draw(s, [p, ...one, o]);
  const two = route(s, side(p, 'L'), side(o, 'L'));
  if (!two) return false;
  draw(s, [p, ...two, o]);
  return true;
}

/** 자리가 맞는 시드를 찾아 푼다 */
function solved(c: ArcadeConfig, build: (s: GameSession, o: Order) => boolean) {
  for (let seed = 1; seed < 60; seed++) {
    const s = start(c, seed);
    const order = s.arcade!.orders[0];
    if (!order || !build(s, order)) continue;
    s.run(90);
    const clear = events(s).find((e) => e.type === 'clear');
    if (clear?.type !== 'clear') continue;
    return { s, order, clear: clear.clear as ClearedCircuit };
  }
  throw new Error('풀리는 판이 없습니다');
}

describe('클리어 점수(spec 4.3)', () => {
  const plain = {
    orders: [3], elements: 5, wires: 14, loops: 2, junctions: 2, grade: 'mixed',
    special: 0, combo: 1.75, b2b: true, perfect: true,
  } as const; // prettier-ignore

  it('spec의 예시와 같다', () => {
    expect(clearScore({ ...plain, orders: [3] }).total).toBe(3465);
  });
  it('도선 점수는 소자 점수까지만, 주문 둘은 두 배', () => {
    const f = { ...plain, combo: 1, b2b: false, perfect: false };
    const base = clearScore({ ...f, orders: [1] }).total;
    expect(clearScore({ ...f, orders: [1], wires: 30 }).total).toBe(base + 80);
    expect(clearScore({ ...f, orders: [1], wires: 300 }).total).toBe(base + 80);
    expect(clearScore({ ...f, orders: [1, 1] }).total).toBe((base + 100) * 2);
  });
});

describe('주문과 회로 클리어', () => {
  it.each([1, 2, 3, 4, 5])('시드 %i: 전원 단자와 주문이 처음부터 판에 있다', (seed) => {
    const s = start(config, seed);
    expect(s.arcade!.powers).toHaveLength(1);
    expect(s.arcade!.orders).toHaveLength(1);
  });

  it('점등: 회로가 사라지고 전원 단자만 남는다. 잉크와 전지가 찬다', () => {
    const c = only('lit', { battery: { ...config.battery, emf: [9] } });
    const { s, clear, order } = solved(c, (g, o) => {
      g.ink.spend(15);
      return ring(g, o, o.needs);
    });
    expect(order.needs).toEqual([6]);
    expect(clear.parts.map((p) => p.kind).sort()).toEqual(['bulb', 'resistor']);
    expect(clear.wires.length).toBeGreaterThan(0);
    expect(clear.score).toMatchObject({ grade: 'series', elements: 2, loops: 1, combo: 1 });
    expect(s.arcade!.score).toBe(clear.score.total);
    expect(s.board.partList.every((p) => p.fixed)).toBe(true);
    expect(s.board.wireCellCount).toBe(0);
    expect(s.ink.value).toBeGreaterThan(5 + 5);
    expect((s.circuit.get(clear.batteries[0]!) as Battery).charge).toBeCloseTo(1, 6);
    // 잠시 뒤 다음 주문
    s.run(120);
    expect(s.arcade!.orders).toHaveLength(1);
    expect(s.arcade!.orders[0]!.id).not.toBe(order.id);
  });

  it('합성저항: 단자 사이의 저항이 맞으면 PERFECT', () => {
    const { clear, s } = solved(only('series'), (g, o) => {
      const [p, q] = o.cells as [Cell, Cell];
      const path = route(g, p, q);
      if (!path || !insert(g, path, o.needs)) return false;
      draw(g, path);
      return true;
    });
    expect(clear.score).toMatchObject({ perfect: true, grade: 'series', loops: 1, junctions: 0 });
    expect(clear.parts).toHaveLength(2);
    expect(s.board.wireCellCount).toBe(0);
    expect(s.board.terminals.size).toBe(0);
  });

  it('전류가 흐르지 않는 가지는 남는다', () => {
    const { s } = solved(only('lit', { battery: { ...config.battery, emf: [6] } }), (g, o) => {
      if (!ring(g, o, [])) return false;
      // 고리에서 밖으로 두 칸 뻗은 도선
      for (let y = 1; y < 6; y++) {
        for (let x = 0; x < 8; x++) {
          const [a, b, c]: Cell[] = [[x, y], [x + 1, y], [x + 2, y]]; // prettier-ignore
          if (!g.board.wireSides(...a!) || !g.board.isEmpty(...b!)) continue;
          if (!g.board.isEmpty(...c!)) continue;
          draw(g, [a!, b!, c!]);
          return true;
        }
      }
      return false;
    });
    expect(s.board.wireCellCount).toBe(2);
    expect(s.board.partList.every((p) => p.fixed)).toBe(true);
  });

  it('검류계 평형: 휘트스톤 보너스', () => {
    const c = only('balance', { battery: { ...config.battery, emf: [6] } });
    const { clear } = solved(c, (g, o) => {
      const [x, y] = o.cells[0]!;
      const [r1, r2, r3, r4] = o.needs as [number, number, number, number];
      const put = (R: number, cx: number, cy: number) =>
        g.board.place(toPartSpec({ type: 'resistor', R, P: 5 }, `T${cx}_${cy}`, cx, cy, 90)).ok;
      const arms = [put(r1, x - 1, y - 1), put(r2, x - 1, y + 1), put(r3, x + 1, y - 1), put(r4, x + 1, y + 1)]; // prettier-ignore
      if (arms.includes(false)) return false;
      const rails = [y - 2, y + 2].map((to): Cell[] => [
        [x - 1, y],
        [x - 1, (y + to) / 2],
        [x - 1, to],
        [x, to],
        [x + 1, to],
        [x + 1, (y + to) / 2],
        [x + 1, y],
      ]);
      if (rails.some((r) => r.slice(2, 5).some((c) => !g.board.isEmpty(...c)))) return false;
      draw(g, [[x - 1, y], [x, y], [x + 1, y]]); // prettier-ignore
      for (const r of rails) draw(g, r);
      const p = g.arcade!.powers[0]!.cell;
      const one = route(g, side(p, 'L'), [x - 1, y - 2], [side(p, 'R')]);
      if (!one) return false;
      draw(g, [p, ...one]);
      const two = route(g, side(p, 'R'), [x + 1, y + 2]);
      if (!two) return false;
      draw(g, [p, ...two]);
      return true;
    });
    expect(clear.wheatstone).not.toBeNull();
    expect(clear.score.special).toBeGreaterThanOrEqual(1500);
    expect(clear.score.grade).toBe('bridge');
    expect(clear.parts.filter((p) => p.kind === 'resistor')).toHaveLength(4);
  });

  it('마감을 놓치면 콤보가 끊기고 다른 주문으로 바뀐다', () => {
    const s = start(only('series'));
    const first = s.arcade!.orders[0]!.id;
    s.arcade!.streak = 3;
    s.arcade!.comboLeft = 9999;
    s.run(60 * 62);
    expect(events(s).some((e) => e.type === 'missed')).toBe(true);
    expect(s.arcade!.streak).toBe(0);
    expect(s.arcade!.orders[0]!.id).not.toBe(first);
    expect(s.finished).toBe(false);
  });
});

it('검토용으로 높은 레벨부터 시작할 수 있다', () => {
  const opts = { seed: 3, mode: 'arcade', arcade: quiet(), level: 8 } as const;
  const s = new GameSession(arcadeStage(quiet()), opts);
  s.run(60 * 10);
  expect(s.arcade!.level).toBe(8);
  expect(s.arcade!.orders).toHaveLength(2);
  expect(s.arcade!.powers).toHaveLength(2);
});

describe('한 번 터지면 끝', () => {
  it('퓨즈가 다 타면 게임 오버', () => {
    const s = start(config);
    s.run(60 * 19);
    expect(s.finished).toBe(false);
    s.run(120);
    expect(s.finished).toBe(true);
    expect(s.arcade!.cause).toBe('fuse');
  });

  it('전지를 단락하면 닳아 없어지지 않고 터진다', () => {
    const s = start(quiet());
    const p = s.arcade!.powers[0]!.cell;
    const path = route(s, side(p, 'L'), side(p, 'R'))!;
    draw(s, [p, ...path, p]);
    s.run(150);
    expect(s.arcade!.cause).toBe('short');
  });
});

describe('용량 5칸(D35, D44)', () => {
  it('버리기·옮기기·돌리기가 함께 쓰고, 8초에 한 칸 찬다', () => {
    const s = start(quiet());
    const free: Cell[] = [];
    for (let x = 0; x < 10; x++) if (s.board.isEmpty(x, 3)) free.push([x, 3]);
    s.board.place(toPartSpec({ type: 'resistor', R: 5, P: 5 }, 'X', ...free[0]!));
    s.advance();
    s.input({ type: 'move', id: 'X', cell: free[1]! });
    s.advance();
    expect(Math.floor(s.arcade!.slots)).toBe(4);
    // 바뀐 것이 없으면 쓰지 않는다
    s.input({ type: 'move', id: 'X', cell: free[1]!, orient: 'h' });
    s.advance();
    expect(Math.floor(s.arcade!.slots)).toBe(4);
    s.input({ type: 'move', id: 'X', cell: free[2]!, orient: 'v' });
    s.input({ type: 'move', id: 'X', cell: free[3]! });
    s.input({ type: 'move', id: 'X', cell: free[4]! });
    s.input({ type: 'pick', item: s.arcade!.conveyor.belt[0]!.id });
    s.input({ type: 'discard' });
    s.advance();
    expect(s.arcade!.canEdit).toBe(false);
    s.drainEvents();
    s.input({ type: 'remove', id: 'X' });
    s.advance();
    expect(s.drainEvents()).toContainEqual(
      expect.objectContaining({ type: 'rejected', reason: 'no_slots' }),
    );
    s.run(60 * 8);
    expect(s.arcade!.canEdit).toBe(true);
  });
});

describe('레벨이 오르면', () => {
  it('특수 칸·둘째 단자·정전이 나오고 막힌 칸은 다시 풀린다', () => {
    const c = quiet();
    const seen = new Set<string>();
    for (let seed = 1; seed <= 3; seed++) {
      const s = start(c, seed);
      s.board.place(toPartSpec({ type: 'resistor', R: 5, P: 5 }, 'X', 4, 3));
      for (let i = 0; i < 60 * 60 * 9; i++) {
        s.advance();
        const a = s.arcade!;
        expect(s.board.blocked.size).toBe(
          a.tiles.filter((t) => t.kind === 'forbidden' && t.warn <= 0).length,
        );
        for (const e of events(s)) {
          seen.add(e.type === 'tile' ? `${e.tile.kind} ${e.state}` : e.type);
        }
      }
      expect(s.arcade!.level).toBe(9);
      expect(s.arcade!.powers).toHaveLength(2);
      expect(s.arcade!.orders.length).toBeGreaterThan(0);
    }
    for (const k of ['bonus on', 'forbidden on', 'hot on', 'hot off', 'blackout', 'level']) {
      expect(seen).toContain(k);
    }
  });

  it('점등 주문은 어느 전압에서도 전구가 끊어지지 않는 저항이 있다', () => {
    for (const emf of config.battery.emf) {
      const r = litRecipe(config, emf).needs[0] ?? 0;
      const level = (emf / (12 + r + 0.1)) ** 2 * 12 / 3; // prettier-ignore
      expect(level).toBeGreaterThan(0.9);
      expect(level).toBeLessThan(1.05);
    }
  });
});

it('같은 시드와 입력이면 같은 판이 된다', () => {
  const run = start(config, 7);
  run.run(30);
  const [item] = run.arcade!.conveyor.belt;
  run.input({ type: 'pick', item: item!.id });
  run.input({ type: 'put', cell: [5, 3] });
  run.input({ type: 'wire', from: [4, 3], to: [5, 3] });
  run.run(600);
  const again = replay(
    arcadeStage(config),
    { seed: 7, mode: 'arcade', arcade: config },
    run.log,
    run.tick,
  );
  expect(again.digest()).toBe(run.digest());
  expect(start(config, 8).digest()).not.toBe(start(config, 7).digest());
});
