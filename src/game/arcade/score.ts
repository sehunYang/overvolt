import type { StructureGrade } from '../../sim';

/** 회로 클리어 점수(spec 4.3) */
export const POINTS = {
  order: 100,
  element: 30,
  wire: 5,
  loop: 80,
  junction: 40,
  bonusTile: 150,
  quick: 10,
} as const;
export const GRADE_POINTS: Record<StructureGrade, number> = {
  simple: 0,
  series: 50,
  parallel: 100,
  mixed: 200,
  bridge: 300,
};
export const CHAIN = { b2b: 1.5, perfect: 1.5, double: 2 } as const;

export interface ClearFacts {
  /** 달성한 주문들의 등급 1~5 */
  orders: number[];
  elements: number;
  wires: number;
  loops: number;
  junctions: number;
  grade: StructureGrade;
  /** 특수 회로와 보너스 칸 */
  special: number;
  /** 콤보 배율(1이면 없음) */
  combo: number;
  b2b: boolean;
  perfect: boolean;
}

export interface ClearScore extends ClearFacts {
  base: number;
  total: number;
}

export function clearScore(f: ClearFacts): ClearScore {
  const order = POINTS.order * f.orders.reduce((a, g) => a + g, 0);
  const parts = POINTS.element * f.elements;
  // 도선만 길게 돌려서 점수를 얻지 못하게 소자 점수까지만 준다.
  const wires = Math.min(POINTS.wire * f.wires, parts);
  const base =
    order +
    parts +
    wires +
    POINTS.loop * Math.max(0, f.loops - 1) +
    POINTS.junction * f.junctions +
    GRADE_POINTS[f.grade] +
    f.special;
  const times =
    f.combo *
    (f.b2b ? CHAIN.b2b : 1) *
    (f.perfect ? CHAIN.perfect : 1) *
    (f.orders.length > 1 ? CHAIN.double : 1);
  return { ...f, base, total: Math.round(base * times) };
}

/** B2B가 이어지는 회로인가: 혼합 이상이거나 특수 회로 */
export const isHigh = (grade: StructureGrade, wheatstone: boolean) =>
  wheatstone || grade === 'mixed' || grade === 'bridge';
