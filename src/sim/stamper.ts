/**
 * MNA 행렬·우변 벡터에 소자를 "찍는" 도구.
 * 노드 번호는 넷리스트 노드이고, 기준 노드(접지)는 unknownOf가 -1을 돌려준다.
 */
export class Stamper {
  constructor(
    readonly n: number,
    readonly matrix: Float64Array,
    readonly rhs: Float64Array,
    private readonly unknownOf: Int32Array,
    readonly dt: number,
  ) {}

  private u(node: number): number {
    return this.unknownOf[node]!;
  }

  /** a–b 사이 컨덕턴스 g [S] */
  conductance(a: number, b: number, g: number): void {
    const ia = this.u(a);
    const ib = this.u(b);
    const { n, matrix: m } = this;
    if (ia >= 0) m[ia * n + ia]! += g;
    if (ib >= 0) m[ib * n + ib]! += g;
    if (ia >= 0 && ib >= 0) {
      m[ia * n + ib]! -= g;
      m[ib * n + ia]! -= g;
    }
  }

  /** 소자 안에서 a → b 방향으로 흐르는 전류원 i [A] (a에서 나가 b로 들어간다) */
  current(a: number, b: number, i: number): void {
    const ia = this.u(a);
    const ib = this.u(b);
    if (ia >= 0) this.rhs[ia]! -= i;
    if (ib >= 0) this.rhs[ib]! += i;
  }
}
