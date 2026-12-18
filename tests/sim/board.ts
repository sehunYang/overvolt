import type { BoardSpec, PartSpec, Side, WireCell } from '../../src/sim';

type Cell = readonly [number, number];

/**
 * 테스트용 보드 만들기. path()로 지나간 칸들 사이의 변을 도선으로 잇는다.
 * 소자가 있는 칸에는 도선을 넣지 않는다(소자의 단자 변이 그 자리를 맡는다).
 */
export class BoardBuilder {
  private readonly parts: PartSpec[] = [];
  private readonly links: [Cell, Cell][] = [];

  constructor(
    readonly width: number,
    readonly height: number,
  ) {}

  part(p: PartSpec): this {
    this.parts.push(p);
    return this;
  }

  path(...cells: Cell[]): this {
    for (let i = 0; i + 1 < cells.length; i++) this.links.push([cells[i]!, cells[i + 1]!]);
    return this;
  }

  build(): BoardSpec {
    const key = (c: Cell) => `${c[0]},${c[1]}`;
    const partCells = new Set(this.parts.map((p) => key([p.x, p.y])));
    const sides = new Map<string, Set<Side>>();
    const add = (c: Cell, s: Side) => {
      if (partCells.has(key(c))) return;
      let set = sides.get(key(c));
      if (!set) sides.set(key(c), (set = new Set()));
      set.add(s);
    };
    for (const [a, b] of this.links) {
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      if (Math.abs(dx) + Math.abs(dy) !== 1) throw new Error(`이웃하지 않은 칸: ${a} → ${b}`);
      const [sa, sb]: [Side, Side] =
        dx === 1 ? ['R', 'L'] : dx === -1 ? ['L', 'R'] : dy === 1 ? ['B', 'T'] : ['T', 'B'];
      add(a, sa);
      add(b, sb);
    }
    const wires: WireCell[] = [...sides].map(([k, s]) => {
      const [x, y] = k.split(',').map(Number) as [number, number];
      return { x, y, sides: [...s] };
    });
    return { width: this.width, height: this.height, wires, parts: [...this.parts] };
  }
}

/** 직사각형 둘레를 시계 방향으로 한 바퀴 도는 칸 목록(처음 칸으로 돌아온다). */
export function ring(x0: number, y0: number, x1: number, y1: number): Cell[] {
  const cells: Cell[] = [];
  for (let x = x0; x <= x1; x++) cells.push([x, y0]);
  for (let y = y0 + 1; y <= y1; y++) cells.push([x1, y]);
  for (let x = x1 - 1; x >= x0; x--) cells.push([x, y1]);
  for (let y = y1 - 1; y >= y0; y--) cells.push([x0, y]);
  return cells;
}

/** 상대 오차 */
export function relErr(actual: number, expected: number): number {
  return Math.abs(actual - expected) / Math.abs(expected);
}
