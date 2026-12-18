/** 회로 엔진 상수. 게임 수치(밸런스)는 스테이지 JSON에서, 물리 상수는 여기서 정한다. */

/** 시간 스텝 s (spec 2.2) */
export const DT = 1e-3;
/** 모든 노드에서 기준 노드로 거는 아주 작은 컨덕턴스 S (spec 2.2) */
export const GMIN = 1e-9;
/** 저항값의 하한 Ω. 0 Ω(가변저항 끝)이 무한 컨덕턴스가 되지 않게 한다. */
export const R_MIN = 1e-3;
/**
 * 전류계·검류계 내부저항 Ω.
 * spec 2.3은 "0 V 전압원"이지만, 전류계 두 개를 병렬로 이으면 전압원 고리가 되어
 * 행렬이 특이해진다. 아주 작은 저항으로 두면 같은 결과(직렬 오차 < 0.01%)에 늘 풀린다.
 */
export const METER_R = 1e-4;

/** 전지 기본값 (spec 2.2, 2.3) */
export const BATTERY_R = 0.1;
export const BATTERY_RATED_CURRENT = 3;
/** 정격 전류 초과가 이만큼 이어지면 폭발 s */
export const BATTERY_OVERCURRENT_TIME = 2;
/** 남은 용량이 이 비율 아래로 내려가면 기전력이 0까지 선형으로 떨어진다. */
export const BATTERY_FADE = 0.1;

/** 저항 열 모델 (spec 2.3a): dT/dt = k·P − (T − T₀)/τ */
export const HEAT_TAU = 3;
/**
 * 정격 전력의 몇 배에서 정상 상태 온도가 소손 한계에 닿는가.
 * 1.2 → 정격 110%는 영원히 버티고, 150%는 약 4.8초, 300%는 약 1.5초 만에 소손.
 */
export const BURN_POWER_RATIO = 1.2;
export const RESISTOR_RATED_POWER = 2;
/** 실온과 소손 온도 °C (화면 색 표현용) */
export const T_AMBIENT = 20;
export const T_BURN = 320;

/** 전구 밝기(P/P정격)가 이것을 넘으면 필라멘트가 끊어진다 (spec 2.3) */
export const BULB_BURN_RATIO = 1.5;

export const RHEOSTAT_MAX = 100;
