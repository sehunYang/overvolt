import { BULB_BURN_RATIO } from '../constants';
import type { Stamper } from '../stamper';
import type { BulbSpec } from '../types';
import { Element, type SimEvent } from './element';

/** 전구: 고정 저항. 밝기 = P/P정격, 150% 초과 → 필라멘트 끊어짐 (spec 2.3). */
export class Bulb extends Element<BulbSpec> {
  get ohms(): number {
    return this.spec.ohms;
  }

  get brightness(): number {
    return this.failed ? 0 : this.power / this.spec.ratedPower;
  }

  stampMatrix(s: Stamper): void {
    if (!this.failed) s.conductance(this.a, this.b, 1 / this.spec.ohms);
  }

  update(v: number, _dt: number, t: number, events: SimEvent[]): void {
    this.voltage = v;
    this.current = this.failed ? 0 : v / this.spec.ohms;
    if (!this.failed && this.brightness > BULB_BURN_RATIO) this.fail('burnout', t, events);
  }
}
