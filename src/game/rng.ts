/**
 * 시드 기반 난수(sfc32, 시드는 splitmix32로 펼침). 게임 로직의 모든 무작위는 여기서 나온다.
 * 상태가 정수 4개라 저장·복원(리플레이, 디버그)이 쉽다.
 */
export class Rng {
  private a: number;
  private b: number;
  private c: number;
  private d: number;

  constructor(seed: number) {
    let s = seed >>> 0;
    const split = () => {
      s = (s + 0x9e3779b9) >>> 0;
      let z = s;
      z = Math.imul(z ^ (z >>> 16), 0x85ebca6b);
      z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35);
      return (z ^ (z >>> 16)) >>> 0;
    };
    this.a = split();
    this.b = split();
    this.c = split();
    this.d = split();
    for (let i = 0; i < 12; i++) this.u32();
  }

  /** 0 ~ 2³²−1 정수 */
  u32(): number {
    const t = (((this.a + this.b) >>> 0) + this.d) >>> 0;
    this.d = (this.d + 1) >>> 0;
    this.a = this.b ^ (this.b >>> 9);
    this.b = (this.c + (this.c << 3)) >>> 0;
    this.c = (this.c << 21) | (this.c >>> 11);
    this.c = (this.c + t) >>> 0;
    return t;
  }

  /** [0, 1) 실수 */
  float(): number {
    return this.u32() / 4294967296;
  }

  /** [0, n) 정수 */
  int(n: number): number {
    return Math.floor(this.float() * n);
  }

  /** [min, max] 정수 */
  range(min: number, max: number): number {
    return min + this.int(max - min + 1);
  }

  pick<T>(items: readonly T[]): T {
    if (items.length === 0) throw new Error('빈 목록에서 고를 수 없습니다.');
    return items[this.int(items.length)]!;
  }

  /** 하위 시스템별로 독립된 난수열(예: 특수 칸, 주문 생성) */
  fork(): Rng {
    return new Rng(this.u32());
  }

  get state(): [number, number, number, number] {
    return [this.a, this.b, this.c, this.d];
  }

  set state(s: [number, number, number, number]) {
    [this.a, this.b, this.c, this.d] = s.map((x) => x >>> 0) as [number, number, number, number];
  }
}
