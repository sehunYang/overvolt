/**
 * 아케이드 수치(content/arcade.json, spec 4). 시간은 모두 초이고, 밸런스는 이 파일만 고쳐서 맞춘다.
 */
export type RecipeKind =
  'lit' | 'current' | 'series' | 'parallel' | 'mixed' | 'voltage' | 'balance';

export interface ArcadeLevel {
  interval: number;
  fuse: number;
  /** 주문 마감 */
  deadline: number;
  /** 주문 종류별 나올 비율 */
  orders: Partial<Record<RecipeKind, number>>;
  /** 동시 주문 수(기본 1) */
  count?: number;
}

interface TileRule {
  level: number;
  max: number;
}

export interface ArcadeConfig {
  board: { w: number; h: number };
  ink: { max: number; regen: number; clear: number };
  /** 버리기·회전·옮기기가 함께 쓰는 용량(D35) */
  slots: { max: number; recharge: number };
  /** second = 전원 단자가 둘이 되는 레벨 */
  battery: {
    emf: number[];
    r: number;
    capacity: number;
    recharge: number;
    respawn: number;
    second: number;
  };
  /** 주문을 이만큼 유지하면 클리어 */
  hold: { normal: number; balance: number };
  /** 저항·전압 주문의 허용 오차 비율 */
  tolerance: number;
  /** 점등 주문의 최소 밝기 */
  lit: number;
  combo: { window: number; step: number; max: number };
  /** 주문이 끝난 뒤 다음 주문까지 */
  gap: number;
  levelSeconds: number;
  resistors: { values: number[]; P: number };
  /** needed = 주문을 푸는 데 필요한 소자가 나올 확률. 나머지는 종류별 비율 */
  supply: Record<'needed' | 'resistor' | 'bulb' | 'ammeter' | 'rheostat' | 'switch', number>;
  tiles: {
    warn: number;
    life: number;
    /** 특수 칸이 생기는 평균 간격 */
    every: number;
    bonus: TileRule;
    forbidden: TileRule;
    hot: TileRule;
  };
  blackout: { level: number; seconds: number; every: number[] };
  /** 레벨 1부터. 마지막 줄이 그 뒤로 이어진다 */
  levels: ArcadeLevel[];
}

/** 레벨의 수치. 표보다 높으면 마지막 줄 */
export const levelRow = (c: ArcadeConfig, level: number): ArcadeLevel =>
  c.levels[Math.min(level, c.levels.length) - 1]!;
