import type { Stamper } from '../stamper';
import type { CapacitorSpec } from '../types';
import { Element, type SimEvent } from './element';

/**
 * 축전기: 후진 오일러 등가 모델.
 *   i = C·(v − v_prev)/dt → 컨덕턴스 C/dt + 전류원 −C·v_prev/dt
 * 정격전압 초과 → 폭발 (spec 2.3).
 */
export class Capacitor extends Element<CapacitorSpec> {
  /** 직전 스텝의 전압 V (충전 상태) */
  charged = 0;

  /** 저장 에너지 ½CV² J */
  get energy(): number {
    return 0.5 * this.spec.farads * this.charged * this.charged;
  }

  stampMatrix(s: Stamper): void {
    if (!this.failed) s.conductance(this.a, this.b, this.spec.farads / s.dt);
  }

  override stampRhs(s: Stamper): void {
    if (!this.failed) s.current(this.a, this.b, (-this.spec.farads * this.charged) / s.dt);
  }

  update(v: number, dt: number, t: number, events: SimEvent[]): void {
    this.voltage = v;
    if (this.failed) {
      this.current = 0;
      return;
    }
    this.current = (this.spec.farads * (v - this.charged)) / dt;
    this.charged = v;
    if (Math.abs(v) > this.spec.ratedVoltage) this.fail('explode', t, events);
  }
}
