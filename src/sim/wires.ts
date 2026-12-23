import type { Circuit } from './circuit';
import { DenseLU } from './lu';
import { sidePort, terminalSides } from './netlist';
import type { BoardSpec, Side } from './types';

const SIDES: readonly Side[] = ['L', 'R', 'T', 'B'];

/** 도선 칸 하나의 변별 전류. 값은 칸 중심 → 그 변 방향으로 흐르는 전류 A(들어오면 음수). */
export type CellFlow = Partial<Record<Side, number>>;

export interface WireFlowResult {
  /** "x,y" → 변별 전류 */
  cells: Map<string, CellFlow>;
  /** 닫힌 스위치 id → a → b 방향 전류 A */
  switches: Map<string, number>;
}

/**
 * 도선 구간별 전류. MNA에서는 도선이 한 노드로 합쳐져 전류가 보이지 않는다.
 * 노드마다 도선 그래프를 따로 풀어 전류를 나눈다.
 * - 도선 칸 = 칸 중심 꼭짓점 + 변마다 반 칸 구간(저항 1로 같다고 본다: 길이에 비례).
 * - 닫힌 스위치 = 두 단자 접점 사이 구간 하나(도선 한 칸과 같은 길이 → 저항 2).
 * - 소자 단자 접점에서 소자 전류가 들어오고 나간다.
 * 0 Ω 도선망의 전류 분배는 정해지지 않으므로, 같은 굵기의 실제 도선처럼 길이 저항으로 나눈다.
 * 보드가 바뀔 때 build()(분해), 보고 싶을 때 compute()(대입만).
 */
export class WireFlow {
  private nodes: NodeSystem[] = [];
  private readonly board: BoardSpec;

  constructor(board: BoardSpec) {
    this.board = board;
    this.build();
  }

  private build(): void {
    const { width: W, height: H } = this.board;
    // 꼭짓점: 접점(port) + 도선 칸 중심. 구간: (a, b, 저항, 기록 대상)
    type Seg = { u: number; v: number; r: number; cell?: string; side?: Side; sw?: string };
    const portVert = new Map<number, number>();
    const vert = (port: number) => {
      let v = portVert.get(port);
      if (v === undefined) portVert.set(port, (v = portVert.size));
      return v;
    };
    const segs: Seg[] = [];
    let centers = 0;
    const centerBase = 1 << 24;
    for (const w of this.board.wires) {
      const c = centerBase + centers++;
      for (const s of w.sides) {
        segs.push({
          u: c,
          v: vert(sidePort(W, H, w.x, w.y, s)),
          r: 1,
          cell: `${w.x},${w.y}`,
          side: s,
        });
      }
    }
    for (const p of this.board.parts) {
      if (p.kind !== 'switch' || !p.closed) continue;
      const [sa, sb] = terminalSides(p.orient);
      let pa = vert(sidePort(W, H, p.x, p.y, sa));
      let pb = vert(sidePort(W, H, p.x, p.y, sb));
      if (p.reversed) [pa, pb] = [pb, pa];
      segs.push({ u: pa, v: pb, r: 2, sw: p.id });
    }
    // 연결 성분별로 나눈다(= 전기적 노드 하나 안의 도선망).
    const parent = new Map<number, number>();
    const find = (x: number): number => {
      if (!parent.has(x)) parent.set(x, x);
      let r = x;
      while (parent.get(r) !== r) r = parent.get(r)!;
      parent.set(x, r);
      return r;
    };
    for (const s of segs) {
      const a = find(s.u);
      const b = find(s.v);
      if (a !== b) parent.set(a, b);
    }
    const groups = new Map<number, Seg[]>();
    for (const s of segs) {
      const r = find(s.u);
      let g = groups.get(r);
      if (!g) groups.set(r, (g = []));
      g.push(s);
    }
    this.nodes = [];
    for (const g of groups.values()) {
      const local = new Map<number, number>();
      const id = (v: number) => {
        let i = local.get(v);
        if (i === undefined) local.set(v, (i = local.size));
        return i;
      };
      const ls = g.map((s) => ({ ...s, i: id(s.u), j: id(s.v) }));
      const n = local.size - 1; // 꼭짓점 0을 기준으로
      const portsHere: [number, number][] = [];
      for (const [port, v] of portVert) if (local.has(v)) portsHere.push([port, local.get(v)!]);
      let lu: DenseLU | null = null;
      if (n > 0) {
        const m = new Float64Array(n * n);
        for (const s of ls) {
          const g1 = 1 / s.r;
          const a = s.i - 1;
          const b = s.j - 1;
          if (a >= 0) m[a * n + a]! += g1;
          if (b >= 0) m[b * n + b]! += g1;
          if (a >= 0 && b >= 0) {
            m[a * n + b]! -= g1;
            m[b * n + a]! -= g1;
          }
        }
        lu = new DenseLU(m, n);
      }
      this.nodes.push({ n, lu, segs: ls, ports: portsHere });
    }
  }

  /**
   * 지금 회로 해의 소자 전류로 도선 전류를 계산한다. Circuit.step() 뒤에 부른다.
   * probe를 주면 회로 대신 저항계의 전류를 쓴다: into 접점으로 1 A가 들어와 out으로 나간다.
   */
  compute(
    c: Circuit,
    probe?: { currents: ReadonlyMap<string, number>; into: number; out: number },
  ): WireFlowResult {
    const { width: W, height: H } = this.board;
    // 접점별 주입 전류(도선망으로 들어오는 양)
    const inject = new Map<number, number>();
    const add = (port: number, i: number) => inject.set(port, (inject.get(port) ?? 0) + i);
    for (const p of this.board.parts) {
      const current = probe ? probe.currents.get(p.id) : c.get(p.id)?.current;
      if (current === undefined) continue;
      const [sa, sb] = terminalSides(p.orient);
      let pa = sidePort(W, H, p.x, p.y, sa);
      let pb = sidePort(W, H, p.x, p.y, sb);
      if (p.reversed) [pa, pb] = [pb, pa];
      // 소자 안 a → b 전류 I: a 접점에서 도선망을 떠나고, b 접점으로 들어온다.
      add(pa, -current);
      add(pb, current);
    }
    if (probe) {
      add(probe.into, 1);
      add(probe.out, -1);
    }
    const cells = new Map<string, CellFlow>();
    const switches = new Map<string, number>();
    for (const sys of this.nodes) {
      const x = new Float64Array(sys.n + 1);
      if (sys.lu) {
        const rhs = new Float64Array(sys.n);
        for (const [port, v] of sys.ports) if (v > 0) rhs[v - 1]! += inject.get(port) ?? 0;
        const sol = new Float64Array(sys.n);
        sys.lu.solve(rhs, sol);
        x.set(sol, 1);
      }
      for (const s of sys.segs) {
        const i = (x[s.i]! - x[s.j]!) / s.r; // u → v 방향
        if (s.cell) {
          let f = cells.get(s.cell);
          if (!f) cells.set(s.cell, (f = {}));
          f[s.side!] = i; // u = 칸 중심
        } else if (s.sw) {
          switches.set(s.sw, i);
        }
      }
    }
    return { cells, switches };
  }
}

interface NodeSystem {
  n: number;
  lu: DenseLU | null;
  segs: { i: number; j: number; r: number; cell?: string; side?: Side; sw?: string }[];
  /** [접점, 지역 꼭짓점] */
  ports: [number, number][];
}

/** 칸을 지나는 전류의 크기(들어온 전류 합 = 나간 전류 합). */
export function cellThroughput(f: CellFlow): number {
  let out = 0;
  for (const s of SIDES) {
    const v = f[s];
    if (v !== undefined && v > 0) out += v;
  }
  return out;
}
