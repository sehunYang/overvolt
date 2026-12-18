/** 요소 하나 = 두 노드 사이의 변(edge). 분석기는 이 그래프만 본다. */
export interface Edge {
  id: string;
  a: number;
  b: number;
}

/** 노드별 차수(자기 고리 a = b는 제외). */
export function degrees(edges: readonly Edge[]): Map<number, number> {
  const deg = new Map<number, number>();
  for (const e of edges) {
    if (e.a === e.b) continue;
    deg.set(e.a, (deg.get(e.a) ?? 0) + 1);
    deg.set(e.b, (deg.get(e.b) ?? 0) + 1);
  }
  return deg;
}

/** 독립 고리(메시) 수 = 요소 수 − 노드 수 + 연결 성분 수. */
export function loopCount(edges: readonly Edge[]): number {
  const real = edges.filter((e) => e.a !== e.b);
  const parent = new Map<number, number>();
  const find = (x: number): number => {
    let r = x;
    while (parent.get(r) !== r) r = parent.get(r)!;
    parent.set(x, r);
    return r;
  };
  for (const e of real) {
    if (!parent.has(e.a)) parent.set(e.a, e.a);
    if (!parent.has(e.b)) parent.set(e.b, e.b);
  }
  let components = parent.size;
  for (const e of real) {
    const ra = find(e.a);
    const rb = find(e.b);
    if (ra !== rb) {
      parent.set(ra, rb);
      components--;
    }
  }
  return real.length - parent.size + components;
}

/** 가지가 3개 이상 모이는 접합점 수. */
export function junctionCount(edges: readonly Edge[]): number {
  let n = 0;
  for (const d of degrees(edges).values()) if (d >= 3) n++;
  return n;
}
