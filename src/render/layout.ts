/**
 * 화면 배치(승인 시안 v3.65). 단위는 도트, 전체 1280×720. 1920×1080에서 1도트 = 1.5 px이다.
 * DOM 화면(글자·메뉴)은 같은 비율의 1920×1080 좌표를 쓴다(도트 × DOM_K).
 */
export const WORLD_W = 1280;
export const WORLD_H = 720;
export const DOM_K = 1.5;
export const CELL = 96;

/** 판이 놓이는 자리의 가운데 */
export const BOARD_CX = 624;
export const BOARD_CY = 354;
export const LAMP_Y = 90;

export const GAUGES = [
  { x: 16, y: 94 },
  { x: 16, y: 280 },
] as const;
export const GAUGE = { w: 192, h: 162, pivotX: 95, pivotY: 118.9, radius: 86.9, dialBottom: 105 };
/** 바늘 각도(도). 왼쪽 끝 → 오른쪽 끝 */
export const GAUGE_ANGLE = { from: -149.7, to: -30.3 };

export const GOALS = { x: 1052, y: 94, w: 192, h: 520 };
export const OVERVOLT = { x: 216, y: 31 };

export const BELT_Y = 652;
export const BIN = { x: 24, y: 625, w: 73, h: 84 };
export const SEGMENTS = 5;
export const SEGMENT_W = 192;
export const DIVIDER_W = 10;
export const segmentX = (k: number) => BIN.x + BIN.w + k * (SEGMENT_W + DIVIDER_W);
/** 벨트 k번째 자리 소자의 가운데 x */
export const slotX = (k: number) => segmentX(k) + DIVIDER_W + SEGMENT_W / 2;
/** 벨트 위 소자의 단자 줄 y */
export const BELT_PART_Y = BELT_Y + 25;
export const FUSE_Y = 621;
export const PRESS = { x: 1101, y: 600, dieX: 55, dieY: 31 };
/** 새 소자가 찍히는 자리 */
export const DIE_X = PRESS.x + PRESS.dieX + 42;

/** 해설 화면의 판 가운데 x (시안 v3.70) */
export const DEBRIEF_CX = 420;

export interface BoardRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** 칸 수에 맞춘 판 영역(칸만, 테두리 제외) */
export function boardRect(cols: number, rows: number, centerX = BOARD_CX): BoardRect {
  const w = cols * CELL;
  const h = rows * CELL;
  return { x: centerX - w / 2, y: BOARD_CY - h / 2, w, h };
}
