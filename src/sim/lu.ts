/**
 * 밀집 행렬 LU 분해(부분 피벗). 행렬은 행 우선 Float64Array(n×n)이다.
 * 행렬이 바뀔 때만 factor()를 다시 하고, 매 시간 스텝에는 solve()만 한다.
 */
export class DenseLU {
  readonly n: number;
  private readonly lu: Float64Array;
  private readonly perm: Int32Array;

  constructor(matrix: Float64Array, n: number) {
    this.n = n;
    this.lu = new Float64Array(matrix);
    this.perm = new Int32Array(n);
    this.factor();
  }

  private factor(): void {
    const { n, lu, perm } = this;
    for (let i = 0; i < n; i++) perm[i] = i;
    for (let k = 0; k < n; k++) {
      let piv = k;
      let max = Math.abs(lu[k * n + k]!);
      for (let i = k + 1; i < n; i++) {
        const v = Math.abs(lu[i * n + k]!);
        if (v > max) {
          max = v;
          piv = i;
        }
      }
      if (max === 0) throw new Error(`특이 행렬입니다(열 ${k}).`);
      if (piv !== k) {
        const rk = k * n;
        const rp = piv * n;
        for (let j = 0; j < n; j++) {
          const t = lu[rk + j]!;
          lu[rk + j] = lu[rp + j]!;
          lu[rp + j] = t;
        }
        const t = perm[k]!;
        perm[k] = perm[piv]!;
        perm[piv] = t;
      }
      const rk = k * n;
      const d = lu[rk + k]!;
      for (let i = k + 1; i < n; i++) {
        const ri = i * n;
        const f = lu[ri + k]! / d;
        if (f === 0) continue;
        lu[ri + k] = f;
        for (let j = k + 1; j < n; j++) lu[ri + j]! -= f * lu[rk + j]!;
      }
    }
  }

  /** A x = b 를 풀어 out에 쓴다. */
  solve(b: Float64Array, out: Float64Array): void {
    const { n, lu, perm } = this;
    for (let i = 0; i < n; i++) {
      let s = b[perm[i]!]!;
      const ri = i * n;
      for (let j = 0; j < i; j++) s -= lu[ri + j]! * out[j]!;
      out[i] = s;
    }
    for (let i = n - 1; i >= 0; i--) {
      let s = out[i]!;
      const ri = i * n;
      for (let j = i + 1; j < n; j++) s -= lu[ri + j]! * out[j]!;
      out[i] = s / lu[ri + i]!;
    }
  }
}
