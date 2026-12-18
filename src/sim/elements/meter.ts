import { METER_R } from '../constants';
import type { Stamper } from '../stamper';
import type { AmmeterSpec, GalvanometerSpec } from '../types';
import { Element } from './element';

/**
 * 전류계·검류계: 아주 작은 내부저항(METER_R)으로 둔다.
 * current는 a(+단자) → b 방향이 양수다. 병렬로 연결하면 실제처럼 단락이 된다.
 * 계측기는 고장 나지 않는다.
 */
export class Meter extends Element<AmmeterSpec | GalvanometerSpec> {
  stampMatrix(s: Stamper): void {
    s.conductance(this.a, this.b, 1 / METER_R);
  }

  update(v: number): void {
    this.voltage = v;
    this.current = v / METER_R;
  }
}
