/**
 * 회로 엔진이 받는 보드 설명. 게임 상태(src/game)가 이것을 만들어 넘긴다.
 *
 * 좌표: x는 왼쪽→오른쪽 열, y는 위→아래 행. 셀 하나는 4개의 변(L, R, T, B)을 가진다.
 * 이웃한 두 셀이 공유하는 변은 같은 접점(port)이다.
 */
export type Side = 'L' | 'R' | 'T' | 'B';

/** 소자 방향. 'h' = 단자가 왼쪽(a)·오른쪽(b), 'v' = 위(a)·아래(b). */
export type Orientation = 'h' | 'v';

/** 한 셀 안의 도선. 나열한 변들은 모두 서로 연결된다(접합점). */
export interface WireCell {
  x: number;
  y: number;
  sides: readonly Side[];
}

interface PartBase {
  /** 보드 안에서 고유한 id. 넷리스트를 다시 만들어도 상태(온도·충전량)를 이어받는 기준이다. */
  id: string;
  x: number;
  y: number;
  orient: Orientation;
  /**
   * 극성 뒤집기. 기본은 a(왼쪽/위) 단자가 +극(전지)·측정 기준(계측기)이다.
   * true이면 b(오른쪽/아래)가 그 역할을 한다.
   */
  reversed?: boolean;
}

export interface BatterySpec extends PartBase {
  kind: 'battery';
  /** 기전력 V */
  emf: number;
  /** 내부저항 Ω (기본 0.1) */
  r?: number;
  /** 용량 A·s (기본 무한) */
  capacity?: number;
  /** 정격 전류 A. 넘긴 상태가 2초 이어지면 폭발 (기본 3 A) */
  ratedCurrent?: number;
}

export interface ResistorSpec extends PartBase {
  kind: 'resistor';
  ohms: number;
  /** 정격 전력 W (기본 2 W) */
  ratedPower?: number;
  /** 미지 저항(물음표 상자). 계산에는 영향이 없고 화면에서 값을 숨긴다. */
  hidden?: boolean;
}

export interface BulbSpec extends PartBase {
  kind: 'bulb';
  ohms: number;
  ratedPower: number;
}

export interface SwitchSpec extends PartBase {
  kind: 'switch';
  closed: boolean;
}

export interface RheostatSpec extends PartBase {
  kind: 'rheostat';
  ohms: number;
  /** 최대 저항 Ω (기본 100) */
  maxOhms?: number;
  ratedPower?: number;
}

export interface AmmeterSpec extends PartBase {
  kind: 'ammeter';
}

export interface GalvanometerSpec extends PartBase {
  kind: 'galvanometer';
}

export interface VoltmeterSpec extends PartBase {
  kind: 'voltmeter';
}

export interface CapacitorSpec extends PartBase {
  kind: 'capacitor';
  farads: number;
  ratedVoltage: number;
}

export type PartSpec =
  | BatterySpec
  | ResistorSpec
  | BulbSpec
  | SwitchSpec
  | RheostatSpec
  | AmmeterSpec
  | GalvanometerSpec
  | VoltmeterSpec
  | CapacitorSpec;

export type PartKind = PartSpec['kind'];

export interface BoardSpec {
  width: number;
  height: number;
  wires: readonly WireCell[];
  parts: readonly PartSpec[];
}
