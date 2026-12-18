import type { BoardSpec, Orientation, PartSpec, Side } from './types';
import { UnionFind } from './unionFind';

export class NetlistError extends Error {
  override name = 'NetlistError';
}

/**
 * 접점(port) 번호.
 * - 세로 변(셀의 왼쪽·오른쪽): x = 0..W, y = 0..H-1 → y*(W+1) + x
 * - 가로 변(셀의 위·아래):     x = 0..W-1, y = 0..H → H*(W+1) + y*W + x
 */
export function portCount(width: number, height: number): number {
  return height * (width + 1) + (height + 1) * width;
}

export function sidePort(width: number, height: number, x: number, y: number, side: Side): number {
  switch (side) {
    case 'L':
      return y * (width + 1) + x;
    case 'R':
      return y * (width + 1) + x + 1;
    case 'T':
      return height * (width + 1) + y * width + x;
    case 'B':
      return height * (width + 1) + (y + 1) * width + x;
  }
}

/** 소자의 두 단자 변. [a, b] = 왼쪽·오른쪽 또는 위·아래. */
export function terminalSides(orient: Orientation): [Side, Side] {
  return orient === 'h' ? ['L', 'R'] : ['T', 'B'];
}

export interface Netlist {
  readonly width: number;
  readonly height: number;
  /** 접점 → 노드 번호. 아무것도 닿지 않은 접점은 -1. */
  readonly portNode: Int32Array;
  readonly nodeCount: number;
  /**
   * 소자 id → [a 노드, b 노드]. a는 reversed가 아니면 왼쪽/위 단자다.
   * (닫힌 스위치는 넷리스트 안에서 도선이 되므로 두 값이 같다.)
   */
  readonly terminals: ReadonlyMap<string, readonly [number, number]>;
}

/**
 * 보드에서 넷리스트를 만든다.
 * 도선과 닫힌 스위치로 이어진 접점을 Union-Find로 묶어 전기적 노드를 만든다.
 * 보드가 바뀔 때(배치·도선·스위치 변경)만 다시 만든다.
 */
export function buildNetlist(board: BoardSpec): Netlist {
  const { width: W, height: H } = board;
  if (!Number.isInteger(W) || !Number.isInteger(H) || W < 1 || H < 1) {
    throw new NetlistError(`보드 크기가 잘못되었습니다: ${W}×${H}`);
  }
  const occupied = new Map<number, string>();
  const claim = (x: number, y: number, what: string): void => {
    if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= W || y >= H) {
      throw new NetlistError(`${what}의 위치 (${x}, ${y})가 보드 밖입니다.`);
    }
    const key = y * W + x;
    const prev = occupied.get(key);
    if (prev !== undefined) {
      throw new NetlistError(`(${x}, ${y}) 칸에 ${prev}와 ${what}가 겹쳐 있습니다.`);
    }
    occupied.set(key, what);
  };

  const n = portCount(W, H);
  const uf = new UnionFind(n);
  const used = new Uint8Array(n);

  for (const w of board.wires) {
    claim(w.x, w.y, '도선');
    let first = -1;
    for (const s of w.sides) {
      const p = sidePort(W, H, w.x, w.y, s);
      used[p] = 1;
      if (first < 0) first = p;
      else uf.union(first, p);
    }
  }

  const ids = new Set<string>();
  const partPorts: [PartSpec, number, number][] = [];
  for (const part of board.parts) {
    if (ids.has(part.id)) throw new NetlistError(`소자 id가 중복됩니다: ${part.id}`);
    ids.add(part.id);
    claim(part.x, part.y, `소자 ${part.id}`);
    const [sa, sb] = terminalSides(part.orient);
    let pa = sidePort(W, H, part.x, part.y, sa);
    let pb = sidePort(W, H, part.x, part.y, sb);
    if (part.reversed) [pa, pb] = [pb, pa];
    used[pa] = 1;
    used[pb] = 1;
    if (part.kind === 'switch' && part.closed) uf.union(pa, pb);
    partPorts.push([part, pa, pb]);
  }

  // 쓰인 접점의 대표에만 노드 번호를 준다(접점 번호 순서라 결정적이다).
  const portNode = new Int32Array(n).fill(-1);
  const rootNode = new Map<number, number>();
  for (let p = 0; p < n; p++) {
    if (!used[p]) continue;
    const r = uf.find(p);
    let node = rootNode.get(r);
    if (node === undefined) {
      node = rootNode.size;
      rootNode.set(r, node);
    }
    portNode[p] = node;
  }

  const terminals = new Map<string, readonly [number, number]>();
  for (const [part, pa, pb] of partPorts) {
    terminals.set(part.id, [portNode[pa]!, portNode[pb]!]);
  }

  return { width: W, height: H, portNode, nodeCount: rootNode.size, terminals };
}
