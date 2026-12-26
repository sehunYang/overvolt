import type { Rng } from '../rng';
import type { ArcadeConfig, RecipeKind } from './config';

/** 주문 하나의 목표와, 풀 수 있음이 보장된 모범 소자 */
export interface Recipe {
  recipe: RecipeKind;
  kind: 'lit' | 'current' | 'resistance' | 'voltage' | 'balance';
  /** 주문 등급 1~5 (spec 4.3 ①) */
  grade: number;
  /** 저항 Ω, 전압 V, 전류 A 목표. 점등·평형은 0 */
  goal: number;
  /** 모범 풀이에 드는 저항값들 */
  needs: number[];
}

/** 주문에 꽂히는 전구: 6 V 3 W */
export const ORDER_BULB = { R: 12, P: 3 } as const;
/** 모범 풀이의 저항이 넘지 않아야 하는 정격 대비 전력 */
const SAFE = 0.8;

const near = (a: number, b: number) => Math.abs(a - b) < 1e-6;
/** 읽기 쉬운 목표 값인가(0.5 단위) */
const tidy = (v: number) => near(v * 2, Math.round(v * 2));

function pairs(values: readonly number[]): [number, number][] {
  return values.flatMap((a, i) => values.slice(i).map((b): [number, number] => [a, b]));
}

/** 저항 하나로 되는 값은 주문하지 않는다. 합성을 해야 하는 주문이기 때문이다. */
const composed = (c: ArcadeConfig, v: number) =>
  tidy(v) && c.resistors.values.every((r) => Math.abs(r - v) / v > c.tolerance);

const parallel = (a: number, b: number) => (a * b) / (a + b);

export function seriesRecipes(c: ArcadeConfig): Recipe[] {
  return pairs(c.resistors.values)
    .map((needs) => ({ needs, goal: needs[0] + needs[1] }))
    .filter(({ goal }) => composed(c, goal))
    .map((r) => ({ ...r, recipe: 'series', kind: 'resistance', grade: 2 }));
}

export function parallelRecipes(c: ArcadeConfig): Recipe[] {
  return pairs(c.resistors.values)
    .map((needs) => ({ needs, goal: parallel(...needs) }))
    .filter(({ goal }) => composed(c, goal))
    .map((r) => ({ ...r, recipe: 'parallel', kind: 'resistance', grade: 3 }));
}

export function mixedRecipes(c: ArcadeConfig): Recipe[] {
  return c.resistors.values
    .flatMap((r) => pairs(c.resistors.values).map(([a, b]) => ({ r, a, b })))
    .filter(({ a, b }) => tidy(parallel(a, b)))
    .map(({ r, a, b }) => ({ needs: [r, a, b], goal: r + parallel(a, b) }))
    .filter(({ goal }) => composed(c, goal))
    .map((r) => ({ ...r, recipe: 'mixed', kind: 'resistance', grade: 4 }));
}

export function voltageRecipes(c: ArcadeConfig, emf: number): Recipe[] {
  const { values, P } = c.resistors;
  return values
    .flatMap((a) => values.map((b): [number, number] => [a, b]))
    .map(([a, b]) => ({ needs: [a, b], goal: (emf * b) / (a + b), i: emf / (a + b) }))
    .filter(({ goal, needs, i }) => tidy(goal) && needs.every((r) => i * i * r <= SAFE * P))
    .map(({ needs, goal }) => ({ needs, goal, recipe: 'voltage', kind: 'voltage', grade: 3 }));
}

export function currentRecipes(c: ArcadeConfig, emf: number): Recipe[] {
  const { values, P } = c.resistors;
  return values
    .map((r) => ({ needs: [r], goal: emf / r }))
    .filter(
      ({ goal, needs }) =>
        near(goal * 20, Math.round(goal * 20)) && goal ** 2 * needs[0]! <= SAFE * P,
    )
    .map((r) => ({ ...r, recipe: 'current', kind: 'current', grade: 2 }));
}

export function balanceRecipes(c: ArcadeConfig, emf: number): Recipe[] {
  const { values, P } = c.resistors;
  const sides = values
    .flatMap((a) => values.map((b): [number, number] => [a, b]))
    .filter(([a, b]) => Math.max(a, b) * (emf / (a + b)) ** 2 <= SAFE * P);
  return sides.flatMap(([a, b], i) =>
    sides
      .slice(i)
      .filter(([x, y]) => near(a * y, b * x))
      .map(([x, y]): Recipe => ({
        needs: [a, b, x, y],
        goal: 0,
        recipe: 'balance',
        kind: 'balance',
        grade: 5,
      })),
  );
}

/** 전구를 80% 이상, 끊어지지 않게 켜는 데 필요한 직렬 저항. 전지가 6 V면 없다 */
export function litRecipe(c: ArcadeConfig, emf: number): Recipe {
  const volts = Math.sqrt(ORDER_BULB.R * ORDER_BULB.P);
  const extra = ORDER_BULB.R * (emf / volts - 1);
  const r = c.resistors.values.find((v) => near(v, extra));
  return { recipe: 'lit', kind: 'lit', grade: r ? 2 : 1, goal: 0, needs: r ? [r] : [] };
}

export function pickRecipe(c: ArcadeConfig, kind: RecipeKind, emf: number, rng: Rng): Recipe {
  switch (kind) {
    case 'lit':
      return litRecipe(c, emf);
    case 'current':
      return rng.pick(currentRecipes(c, emf));
    case 'series':
      return rng.pick(seriesRecipes(c));
    case 'parallel':
      return rng.pick(parallelRecipes(c));
    case 'mixed':
      return rng.pick(mixedRecipes(c));
    case 'voltage':
      return rng.pick(voltageRecipes(c, emf));
    case 'balance':
      return rng.pick(balanceRecipes(c, emf));
  }
}

/** 비율에 따라 하나를 고른다 */
export function weighted<K extends string>(table: Partial<Record<K, number>>, rng: Rng): K {
  const rows = Object.entries(table) as [K, number][];
  let at = rng.float() * rows.reduce((a, [, w]) => a + w, 0);
  for (const [k, w] of rows) if ((at -= w) < 0) return k;
  return rows.at(-1)![0];
}
