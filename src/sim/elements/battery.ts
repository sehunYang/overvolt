import {
  BATTERY_FADE,
  BATTERY_OVERCURRENT_TIME,
  BATTERY_R,
  BATTERY_RATED_CURRENT,
  R_MIN,
} from '../constants';
import type { Stamper } from '../stamper';
import type { BatterySpec } from '../types';
import { Element, type SimEvent } from './element';

/**
 * 전지: 기전력 E와 내부저항 r(노턴 등가: 컨덕턴스 1/r + 전류원 E/r).
 * a가 +극이다. 소자 안 전류 current(a→b)는 방전 중에 음수이므로 output = −current.
 * - 용량: 꺼낸 전하가 쌓이고, 남은 용량이 10% 아래로 가면 기전력이 0까지 선형으로 떨어진다.
 * - 정격 전류 초과가 2초 이어지면 폭발한다(단락 벌칙, spec 2.2).
 */
export class Battery extends Element<BatterySpec> {
  /** 꺼낸 전하 A·s */
  drawn = 0;
  /** 정격 전류를 넘은 채 이어진 시간 s */
  overTime = 0;

  get r(): number {
    return Math.max(R_MIN, this.spec.r ?? BATTERY_R);
  }

  get capacity(): number {
    return this.spec.capacity ?? Infinity;
  }

  /** 남은 용량 비율 0..1 */
  get charge(): number {
    const c = this.capacity;
    return c === Infinity ? 1 : Math.max(0, 1 - this.drawn / c);
  }

  /** 지금의 기전력 V */
  get emf(): number {
    return this.spec.emf * Math.min(1, this.charge / BATTERY_FADE);
  }

  /** 전지가 회로로 내보내는 전류(+극에서 나감) A */
  get output(): number {
    return 0 - this.current; // -0 대신 0
  }

  /** 단자 전압 V (+극 − −극) */
  get terminalVoltage(): number {
    return this.voltage;
  }

  /** 용량의 ratio만큼 충전한다(아케이드의 회로 클리어). 가득 차면 그친다 */
  recharge(ratio: number): void {
    if (this.capacity !== Infinity) this.drawn = Math.max(0, this.drawn - ratio * this.capacity);
  }

  override revive(): void {
    super.revive();
    this.overTime = 0;
  }

  stampMatrix(s: Stamper): void {
    if (!this.failed) s.conductance(this.a, this.b, 1 / this.r);
  }

  override stampRhs(s: Stamper): void {
    // i(a→b) = (v − E)/r = v/r − E/r → 상수항 −E/r
    if (!this.failed) s.current(this.a, this.b, -this.emf / this.r);
  }

  update(v: number, dt: number, t: number, events: SimEvent[]): void {
    this.voltage = v;
    if (this.failed) {
      this.current = 0;
      return;
    }
    this.current = (v - this.emf) / this.r;
    const out = Math.abs(this.current);
    const rated = this.spec.ratedCurrent ?? BATTERY_RATED_CURRENT;
    // 정격까지만 닳는 것으로 센다. 단락 때 순식간에 비어 버리면 과전류 폭발 규칙이 듣지 않는다.
    this.drawn += Math.min(out, rated) * dt;
    this.overTime = out > rated ? this.overTime + dt : 0;
    // 부동소수점 누적 오차로 2초 경계를 놓치지 않게 아주 작은 여유를 둔다.
    if (this.overTime >= BATTERY_OVERCURRENT_TIME - 1e-9) this.fail('explode', t, events);
  }
}
