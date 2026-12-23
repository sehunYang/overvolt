import { Conveyor } from '../conveyor';
import type { PartDef } from '../stage';

/** 다음 소자를 정하는 때: 도착하기 이만큼 전(틱). 찍는 기계가 움직이기 시작하기 직전이다 */
const DECIDE = 72;

/** 아케이드의 벨트: 대본 대신, 그때그때 주문을 보고 소자를 고른다. */
export class SupplyConveyor extends Conveyor {
  private upcoming: PartDef | null = null;

  constructor(
    private readonly choose: () => PartDef,
    interval: number,
    fuse: number,
  ) {
    super([], interval, fuse, true);
  }

  protected override get running(): boolean {
    return true;
  }

  override get next(): PartDef | null {
    return this.upcoming;
  }

  /** 도착이 가까우면 다음 소자를 정한다. 틱마다 부른다 */
  decide(): void {
    if (this.untilNext <= DECIDE) this.upcoming ??= this.choose();
  }

  protected override draw(): PartDef {
    const def = this.upcoming ?? this.choose();
    this.upcoming = null;
    return def;
  }

  override snapshot(): unknown {
    return [super.snapshot(), this.upcoming];
  }
}
