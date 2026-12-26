import type { ArcadeConfig, RecipeKind } from './config';
import type { Recipe } from './recipes';

/** 보스 한 단계: 전원 단자의 전압과, 한꺼번에 해결할 주문들 */
export interface BossStep {
  emf: number;
  /** 정전 속에서 푼다 */
  dark?: boolean;
  orders: { recipe: RecipeKind; goal?: number; needs: number[] }[];
}

/** 챕터 끝의 보스(content/boss/*.json): 배운 회로를 차례로 만든다 */
export interface BossDef {
  interval: number;
  fuse: number;
  deadline: number;
  /** 별 둘의 제한 시간 s */
  par: number;
  steps: BossStep[];
}

const KIND: Record<RecipeKind, [Recipe['kind'], number]> = {
  lit: ['lit', 2],
  current: ['current', 2],
  series: ['resistance', 2],
  parallel: ['resistance', 3],
  mixed: ['resistance', 4],
  voltage: ['voltage', 3],
  balance: ['balance', 5],
};

export function bossRecipe(o: BossStep['orders'][number]): Recipe {
  const [kind, grade] = KIND[o.recipe];
  return { recipe: o.recipe, kind, grade, goal: o.goal ?? 0, needs: o.needs };
}

/** 아케이드 수치에서 레벨·특수 칸·무작위 정전을 빼고 보스의 빠르기를 넣는다 */
export function bossConfig(c: ArcadeConfig, b: BossDef): ArcadeConfig {
  const never = { level: Infinity, max: 0 };
  return {
    ...c,
    battery: { ...c.battery, second: Infinity, capacity: 60 },
    levelSeconds: 1e6,
    supply: { ...c.supply, needed: 0.75, switch: 0 },
    tiles: { ...c.tiles, bonus: never, forbidden: never, hot: never },
    blackout: { ...c.blackout, level: Infinity },
    levels: [{ interval: b.interval, fuse: b.fuse, deadline: b.deadline, orders: {} }],
  };
}
