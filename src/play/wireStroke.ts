import type { BoardState, Cell, Command } from '../game';

/** 가던 방향으로는 칸 경계를 넘자마자, 옆으로는 이만큼 더 가야 꺾는다(칸 가운데에서 잰 거리) */
const AHEAD = 0.5;
const ASIDE = 0.72;
/** 막힌 것을 돌아가는 길이 이보다 길면 그리지 않는다(칸) */
const DETOUR = 6;

const DIRS: Cell[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];
const same = (a: Cell | undefined, b: Cell) => !!a && a[0] === b[0] && a[1] === b[1];

/**
 * 도선 한 획. 손의 떨림은 무시하고, 온 길을 되짚으면 지우고, 막힌 칸과 부품은 돌아서 단자로 잇는다.
 * 판을 바꾸지 않고 명령만 만든다.
 */
export class WireStroke {
  /** 지나온 칸들. fresh = 그 칸으로 오는 구간을 이번 획에서 새로 그렸다 */
  private readonly path: { cell: Cell; fresh: boolean }[];

  constructor(
    private readonly board: BoardState,
    start: Cell,
  ) {
    this.path = [{ cell: start, fresh: false }];
  }

  get tip(): Cell {
    return this.path.at(-1)!.cell;
  }

  /** 한 구간이 전기적으로 이어지는 모양인가: 부품에는 단자 쪽으로만 드나든다 */
  private legal(from: Cell, to: Cell): boolean {
    const b = this.board;
    if (!b.inBoard(...to) || b.blocked.has(b.key(...to))) return false;
    const flat = from[1] === to[1];
    return [from, to].every((c) => {
      const part = b.partAtCell(...c)?.spec;
      return !part || (part.orient === 'h') === flat;
    });
  }

  private drawn(from: Cell, to: Cell): boolean {
    const side = to[0] > from[0] ? 'R' : to[0] < from[0] ? 'L' : to[1] > from[1] ? 'B' : 'T';
    const back = { R: 'L', L: 'R', B: 'T', T: 'B' } as const;
    const b = this.board;
    const has = (c: Cell, s: 'L' | 'R' | 'T' | 'B') =>
      !!b.partAtCell(...c) || !!b.wireSides(...c)?.has(s);
    return has(from, side) && has(to, back[side]);
  }

  private add(to: Cell, out: Command[]): void {
    const from = this.tip;
    this.path.push({ cell: to, fresh: !this.drawn(from, to) });
    out.push({ type: 'wire', from, to });
  }

  /**
   * 손이 (u, v)에 있다. 칸 하나가 1인 판 좌표. end면 손을 뗀 자리라 칸 안이기만 하면 잇는다.
   */
  aim(u: number, v: number, end = false): Command[] {
    const out: Command[] = [];
    const { width, height } = this.board;
    const x = Math.max(0, Math.min(width - 0.01, u));
    const y = Math.max(0, Math.min(height - 0.01, v));
    for (let guard = 0; guard < width + height; guard++) {
      const tip = this.tip;
      const dx = x - tip[0] - 0.5;
      const dy = y - tip[1] - 0.5;
      const before = this.path.at(-2)?.cell;
      const heading: Cell | null = before ? [tip[0] - before[0], tip[1] - before[1]] : null;
      const need = (flat: boolean) =>
        end || !heading || (heading[0] !== 0) === flat ? AHEAD : ASIDE;
      const goX = Math.abs(dx) > need(true);
      const goY = Math.abs(dy) > need(false);
      if (!goX && !goY) break;
      const flat = goX && (!goY || Math.abs(dx) >= Math.abs(dy));
      const to: Cell = flat ? [tip[0] + Math.sign(dx), tip[1]] : [tip[0], tip[1] + Math.sign(dy)];
      if (same(before, to)) {
        if (this.path.pop()!.fresh) out.push({ type: 'unwire', from: to, to: tip });
        continue;
      }
      if (this.legal(tip, to)) {
        this.add(to, out);
        continue;
      }
      const way = this.around(tip, [Math.floor(x), Math.floor(y)], [dx, dy]);
      if (!way) break;
      for (const c of way) this.add(c, out);
    }
    return out;
  }

  /** 막힌 곳을 돌아 goal까지 가는 짧은 길. 길이가 같으면 손이 기운(lean) 쪽으로 돈다. 다른 도선과 부품은 지나지 않는다 */
  private around(from: Cell, goal: Cell, lean: Cell): Cell[] | null {
    const b = this.board;
    if (same(from, goal) || b.blocked.has(b.key(...goal))) return null;
    const mine = new Set(this.path.map((p) => b.key(...p.cell)));
    const back = new Map<number, Cell | null>([[b.key(...from), null]]);
    const toward = (d: Cell) => d[0] * Math.sign(lean[0]) + d[1] * Math.sign(lean[1]);
    const dirs = [...DIRS].sort((p, q) => toward(q) - toward(p));
    let ring: Cell[] = [from];
    for (let step = 0; step < DETOUR && ring.length; step++) {
      const next: Cell[] = [];
      for (const c of ring) {
        for (const [dx, dy] of dirs) {
          const n: Cell = [c[0] + dx, c[1] + dy];
          if (!this.legal(c, n) || back.has(b.key(...n))) continue;
          const goalHere = same(goal, n);
          if (!goalHere && (!b.isEmpty(...n) || mine.has(b.key(...n)))) continue;
          back.set(b.key(...n), c);
          if (goalHere) {
            const way: Cell[] = [];
            for (let p: Cell | null = n; p && !same(from, p); p = back.get(b.key(...p))!) {
              way.unshift(p);
            }
            return way;
          }
          next.push(n);
        }
      }
      ring = next;
    }
    return null;
  }

  /** 잉크가 모자라 from에서 막혔다. 거기까지 되돌려, 잉크가 차면 이어서 그린다 */
  rewind(from: Cell): void {
    const i = this.path.findIndex((p) => same(p.cell, from));
    if (i >= 0) this.path.length = i + 1;
  }
}
