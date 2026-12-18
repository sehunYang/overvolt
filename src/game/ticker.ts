/** 게임 로직 틱 주기 Hz. 렌더링 프레임과 분리된다. */
export const TICK_HZ = 60;

/**
 * 고정 틱 누산기. 화면 쪽이 프레임마다 경과 시간(ms)을 넣으면 이번에 돌릴 틱 수를 돌려준다.
 * 실제 시각을 직접 읽지 않으므로 게임 로직의 결정성을 해치지 않는다.
 * 탭 전환 등으로 시간이 크게 튀면 maxTicksPerFrame까지만 따라잡는다(죽음의 나선 방지).
 */
export class FixedTicker {
  private acc = 0;
  readonly stepMs: number;

  constructor(
    hz = TICK_HZ,
    readonly maxTicksPerFrame = 5,
  ) {
    this.stepMs = 1000 / hz;
  }

  push(elapsedMs: number): number {
    this.acc += Math.max(0, elapsedMs);
    let ticks = Math.floor(this.acc / this.stepMs);
    if (ticks > this.maxTicksPerFrame) {
      ticks = this.maxTicksPerFrame;
      this.acc = 0;
    } else {
      this.acc -= ticks * this.stepMs;
    }
    return ticks;
  }

  /** 다음 틱까지 진행 비율 0..1 (렌더링 보간용) */
  get alpha(): number {
    return this.acc / this.stepMs;
  }
}
