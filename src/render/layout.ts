/**
 * 화면 배치(승인 시안 v3.65). 단위는 도트, 전체 1280×720. 1920×1080에서 1도트 = 1.5 px이다.
 * DOM 화면(글자·메뉴)은 같은 비율의 1920×1080 좌표를 쓴다(도트 × DOM_K).
 */
/** 가운데 부분의 폭. 휴대폰에서는 양옆으로 더 넓어진다(Pipeline.side) */
export const WORLD_W = 1280;
export const WORLD_H = 720;
export const DOM_K = 1.5;
export const CELL = 96;

/** 판이 놓이는 자리의 가운데 */
export const BOARD_CX = 624;
export const BOARD_CY = 354;
export const LAMP_Y = 90;
/** 천장 전구의 가운데 */
export const LAMP_BULB_Y = 79;

export const GAUGES = [
  { x: 16, y: 94 },
  { x: 16, y: 280 },
] as const;
export const GAUGE = { w: 192, h: 162, pivotX: 95, pivotY: 118.9, radius: 86.9, dialBottom: 105 };
/** 바늘 각도(도). 왼쪽 끝 → 오른쪽 끝 */
export const GAUGE_ANGLE = { from: -149.7, to: -30.3 };

/** 작은 계기: 셋째부터 큰 계기 아래에 한 줄에 둘씩, 최대 여섯 */
export const MINI = { w: 94, h: 37, x: 17, y: 452, stepX: 97, stepY: 44, max: 6 } as const;
/** 아케이드 판(10×7칸)의 배율 */
export const ARCADE_SCALE = 0.75;

export const GOALS = { x: 1052, y: 94, w: 192, h: 520 };
/** 파형 창이 있으면(2-6) 목표 칸을 줄이고 그 아래에 둔다 (시안 v3.59) */
export const SCOPE = { x: 1052, y: 322, w: 192, h: 292, goalsH: 222 };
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
export function boardRect(
  cols: number,
  rows: number,
  centerX = BOARD_CX,
  centerY = BOARD_CY,
  scale = 1,
): BoardRect {
  const w = cols * CELL * scale;
  const h = rows * CELL * scale;
  return { x: centerX - w / 2, y: centerY - h / 2, w, h };
}

/**
 * 휴대폰 가로 배치(승인 시안 v3.65). 세로는 늘 720도트이고, 가로는 화면 비율만큼 양옆으로 넓어진다.
 * 가운데(판·벨트)는 PC와 같은 좌표를 쓰고, 콘솔과 위 띠는 화면 양끝에서 잰다.
 */
export const PHONE = {
  minW: 1560,
  maxW: 2100,
  boardX: 640,
  boardY: 362,
  strip: 100,
  /** 양옆 콘솔: 화면 끝에서 떨어진 거리, 위, 폭, 높이 */
  console: { edge: 9, y: 109, w: 333, h: 504 },
  /** 계기 왼쪽 끝(왼쪽 끝에서)과 위 */
  gaugeX: 30,
  gaugeY: [140, 336],
  /** 작은 계기 첫째 줄의 위 */
  miniY: 510,
  /** 과부하 게이지(오른쪽 끝에서) */
  overvolt: { right: 440, y: 18 },
  /** 들고 있는 소자를 보여 주는 자리(오른쪽 끝에서) */
  hand: { right: 175, y: 186 },
} as const;
