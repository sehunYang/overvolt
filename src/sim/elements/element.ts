import type { PartKind, PartSpec } from '../types';
import type { Stamper } from '../stamper';

export type SimEventType = 'burnout' | 'explode';

export interface SimEvent {
  /** 시뮬레이션 시각 s */
  t: number;
  type: SimEventType;
  id: string;
  kind: PartKind;
}

/**
 * 회로 요소. 두 노드(a, b) 사이에 놓인다.
 * - stampMatrix: 행렬에 찍는다. 값이 바뀌면 markDirty로 알린다(LU를 다시 한다).
 * - stampRhs: 매 스텝 바뀌는 우변(전원, 축전기 이력)을 찍는다.
 * - update: 풀이 뒤 전압으로 전류·상태(온도, 충전량)를 갱신한다.
 * - isNonlinear: 2차(다이오드·트랜지스터)에서 Newton–Raphson 반복을 붙일 자리.
 */
export abstract class Element<S extends PartSpec = PartSpec> {
  a = -1;
  b = -1;
  /** a − b 전압 V */
  voltage = 0;
  /** 소자 안에서 a → b 로 흐르는 전류 A */
  current = 0;
  /** 소손·폭발. true이면 열린 회로(아무것도 찍지 않음) */
  failed = false;
  readonly isNonlinear: boolean = false;
  /** 행렬을 다시 찍어야 하면 true. Circuit이 확인 후 되돌린다. */
  dirty = true;

  constructor(protected spec: S) {}

  get id(): string {
    return this.spec.id;
  }

  get kind(): S['kind'] {
    return this.spec.kind;
  }

  /** 같은 id의 소자가 새 보드에서 값만 바뀌었을 때. 상태(온도·충전량)는 유지한다. */
  configure(spec: S): void {
    this.spec = spec;
    this.dirty = true;
  }

  /** 전력 (소자가 받는 쪽이 +) W */
  get power(): number {
    return this.voltage * this.current;
  }

  abstract stampMatrix(s: Stamper): void;

  stampRhs(_s: Stamper): void {}

  /** 기본: 선형 컨덕턴스 전류만 계산한다. */
  abstract update(v: number, dt: number, t: number, events: SimEvent[]): void;

  /** 고장 상태를 되돌린다(스테이지: 단락 폭발한 전지는 3초 뒤 다시 쓸 수 있다). */
  revive(): void {
    if (!this.failed) return;
    this.failed = false;
    this.dirty = true;
  }

  protected fail(type: SimEventType, t: number, events: SimEvent[]): void {
    if (this.failed) return;
    this.failed = true;
    this.dirty = true;
    this.current = 0;
    events.push({ t, type, id: this.id, kind: this.kind });
  }
}
