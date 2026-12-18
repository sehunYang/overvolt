import {
  BURN_POWER_RATIO,
  HEAT_TAU,
  R_MIN,
  RESISTOR_RATED_POWER,
  RHEOSTAT_MAX,
  T_AMBIENT,
  T_BURN,
} from '../constants';
import type { Stamper } from '../stamper';
import type { ResistorSpec, RheostatSpec } from '../types';
import { Element, type SimEvent } from './element';

/**
 * 저항(고정·미지·가변). 열 모델(spec 2.3a):
 *   dT/dt = k·P − (T − T₀)/τ
 * 온도를 "소손 한계 대비 비율" heat로 정규화한다(0 = 실온, 1 = 소손).
 *   d(heat)/dt = m·P / (BURN_POWER_RATIO·P정격·τ) − heat/τ
 * m은 열 배수(과열 칸에서 2, spec 4.1a). 정상 상태 heat = m·P / (1.2·P정격).
 * 한 스텝 동안 P가 일정하다고 보고 정확한 지수 해를 쓴다(dt와 무관하게 안정).
 */
export class Resistor extends Element<ResistorSpec | RheostatSpec> {
  heat = 0;
  heatMultiplier = 1;

  get ohms(): number {
    const s = this.spec;
    const max = s.kind === 'rheostat' ? (s.maxOhms ?? RHEOSTAT_MAX) : Infinity;
    return Math.max(R_MIN, Math.min(s.ohms, max));
  }

  get ratedPower(): number {
    return this.spec.ratedPower ?? RESISTOR_RATED_POWER;
  }

  /** 화면 표현용 온도 °C */
  get temperature(): number {
    return T_AMBIENT + this.heat * (T_BURN - T_AMBIENT);
  }

  stampMatrix(s: Stamper): void {
    if (!this.failed) s.conductance(this.a, this.b, 1 / this.ohms);
  }

  update(v: number, dt: number, t: number, events: SimEvent[]): void {
    this.voltage = v;
    this.current = this.failed ? 0 : v / this.ohms;
    const p = this.failed ? 0 : v * this.current;
    const steady = (this.heatMultiplier * p) / (BURN_POWER_RATIO * this.ratedPower);
    this.heat = steady + (this.heat - steady) * Math.exp(-dt / HEAT_TAU);
    if (!this.failed && this.heat >= 1) this.fail('burnout', t, events);
  }
}
