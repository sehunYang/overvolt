import type { Edge } from './graph';

export type StructureGrade = 'simple' | 'series' | 'parallel' | 'mixed' | 'bridge';

export interface StructureResult {
  grade: StructureGrade;
  /** 직렬 축약 횟수 */
  series: number;
  /** 병렬 축약 횟수 */
  parallel: number;
}

/**
 * 구조 등급(spec 4.3, 5장): 전원의 두 단자 s, t 사이 부하 그래프를
 * 직렬·병렬 축약으로 줄인다.
 * - 부하 1개 → simple
 * - 하나로 줄어들지 않음 → bridge
 * - 직렬만 → series, 병렬만 → parallel, 둘 다 → mixed
 * 한쪽 끝이 매달린 요소(전류가 못 흐름)는 먼저 떼어 낸다.
 */
export function structureGrade(loads: readonly Edge[], s: number, t: number): StructureResult {
  let edges = loads.filter((e) => e.a !== e.b).map((e) => ({ a: e.a, b: e.b }));
  let series = 0;
  let parallel = 0;
  const count = edges.length;

  const degreeOf = () => {
    const d = new Map<number, number>();
    for (const e of edges) {
      d.set(e.a, (d.get(e.a) ?? 0) + 1);
      d.set(e.b, (d.get(e.b) ?? 0) + 1);
    }
    return d;
  };

  for (;;) {
    const deg = degreeOf();
    // 1) 매달린 요소 떼기
    const dangling = edges.findIndex(
      (e) =>
        (e.a !== s && e.a !== t && deg.get(e.a) === 1) ||
        (e.b !== s && e.b !== t && deg.get(e.b) === 1),
    );
    if (dangling >= 0) {
      edges.splice(dangling, 1);
      continue;
    }
    // 2) 병렬: 같은 두 노드 사이의 요소 둘
    let merged = false;
    const seen = new Map<string, number>();
    for (let i = 0; i < edges.length; i++) {
      const e = edges[i]!;
      const key = e.a < e.b ? `${e.a},${e.b}` : `${e.b},${e.a}`;
      if (seen.has(key)) {
        edges.splice(i, 1);
        parallel++;
        merged = true;
        break;
      }
      seen.set(key, i);
    }
    if (merged) continue;
    // 3) 직렬: 단자가 아닌 차수 2 노드
    let node = -1;
    for (const [n, d] of deg) {
      if (d === 2 && n !== s && n !== t) {
        node = n;
        break;
      }
    }
    if (node >= 0) {
      const [i, j] = edges.flatMap((e, k) => (e.a === node || e.b === node ? [k] : []));
      const e1 = edges[i!]!;
      const e2 = edges[j!]!;
      const x = e1.a === node ? e1.b : e1.a;
      const y = e2.a === node ? e2.b : e2.a;
      edges = edges.filter((_, k) => k !== i && k !== j);
      edges.push({ a: x, b: y });
      series++;
      continue;
    }
    break;
  }

  let grade: StructureGrade;
  if (count <= 1) grade = 'simple';
  else if (edges.length !== 1) grade = 'bridge';
  else if (parallel === 0) grade = 'series';
  else if (series === 0) grade = 'parallel';
  else grade = 'mixed';
  return { grade, series, parallel };
}
