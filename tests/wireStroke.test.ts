import { describe, expect, it } from 'vitest';
import { BoardState, toPartSpec, type Cell, type Command } from '../src/game';
import { WireStroke } from '../src/play/wireStroke';

/** 손이 지나간 자리(칸 단위)를 잘게 나눠 따라 그린다 */
function drag(b: BoardState, ...points: Cell[]) {
  const start = points[0]!;
  const s = new WireStroke(b, [Math.floor(start[0]), Math.floor(start[1])]);
  const sent: Command[] = [];
  const run = (cmds: Command[]) => {
    for (const c of cmds) {
      sent.push(c);
      if (c.type === 'wire') expect(b.drawSegment(c.from, c.to, 99).ok).toBe(true);
      if (c.type === 'unwire') expect(b.eraseSegment(c.from, c.to).ok).toBe(true);
    }
  };
  points.slice(1).forEach((p, i) => {
    const from = points[i]!;
    for (let k = 1; k <= 40; k++) {
      run(s.aim(from[0] + ((p[0] - from[0]) * k) / 40, from[1] + ((p[1] - from[1]) * k) / 40));
    }
  });
  run(s.aim(...points.at(-1)!, true));
  return sent;
}
const cells = (b: BoardState) => b.toSpec().wires.map((w) => `${w.x},${w.y}`);
const board = () => new BoardState(6, 5);
const battery = (b: BoardState, x: number, y: number) =>
  b.place(toPartSpec({ type: 'battery', V: 6 }, 'B', x, y, 90), true);

describe('도선 한 획', () => {
  it('비뚤비뚤해도 곧은 선이 된다', () => {
    const b = board();
    drag(b, [0.5, 1.5], [1.6, 1.9], [2.4, 1.1], [3.5, 2.1], [4.5, 1.6]);
    expect(cells(b)).toEqual(['0,1', '1,1', '2,1', '3,1', '4,1']);
  });

  it('모서리를 비스듬히 지나도 계단이 아니라 한 번만 꺾인다', () => {
    const b = board();
    drag(b, [0.5, 0.5], [3.3, 0.6], [3.6, 0.9], [3.5, 3.5]);
    expect(cells(b)).toEqual(['0,0', '1,0', '2,0', '3,0', '3,1', '3,2', '3,3']);
  });

  it('온 길을 되짚으면 지워진다. 전부터 있던 도선은 남는다', () => {
    const b = board();
    b.drawSegment([0, 1], [1, 1], 99);
    drag(b, [0.5, 1.5], [4.5, 1.5], [0.5, 1.5]);
    expect(cells(b)).toEqual(['0,1', '1,1']);
  });

  it('부품 옆구리에서 끌면 단자로 돌아서 잇는다', () => {
    const b = board();
    battery(b, 1, 2);
    drag(b, [1.5, 2.5], [2.6, 2.4]);
    expect(cells(b)).toContain('1,1');
    expect(cells(b)).toContain('2,2');
    expect(b.wireSides(1, 1)!.has('B')).toBe(true);
    // 옆구리로 붙는 도선은 없다
    expect(b.wireSides(2, 2)!.has('L')).toBe(false);
  });

  it('막힌 칸을 지나가면 돌아서 이어진다', () => {
    const b = board();
    b.block(2, 2);
    drag(b, [0.5, 2.5], [4.5, 2.5]);
    expect(cells(b)).not.toContain('2,2');
    const from = b.wireSides(4, 2)!;
    expect(from.size).toBeGreaterThan(0);
    // 0,2에서 4,2까지 끊김 없이 이어진다
    const seen = new Set(['0,2']);
    const queue: Cell[] = [[0, 2]];
    const step = { L: [-1, 0], R: [1, 0], T: [0, -1], B: [0, 1] } as const;
    while (queue.length) {
      const [x, y] = queue.shift()!;
      for (const s of b.wireSides(x, y) ?? []) {
        const n: Cell = [x + step[s][0], y + step[s][1]];
        if (!seen.has(n.join())) queue.push(n);
        seen.add(n.join());
      }
    }
    expect(seen).toContain('4,2');
  });

  it('부품의 단자 쪽으로는 그대로 지나간다', () => {
    const b = board();
    b.place(toPartSpec({ type: 'resistor', R: 5 }, 'R', 2, 1));
    drag(b, [0.5, 1.5], [4.5, 1.5]);
    expect(cells(b)).toEqual(['0,1', '1,1', '3,1', '4,1']);
  });

  it('판 밖으로 나가도 가장자리를 따라 이어진다', () => {
    const b = board();
    drag(b, [0.5, 0.5], [3.5, -0.8]);
    expect(cells(b)).toEqual(['0,0', '1,0', '2,0', '3,0']);
  });
});
