import type { Circuit } from './circuit';
import { GMIN } from './constants';
import { Capacitor } from './elements/capacitor';
import { DenseLU } from './lu';
import { Stamper } from './stamper';

/** 이보다 크면 두 단자가 이어지지 않은 것으로 본다 Ω */
export const OPEN_OHMS = 1e6;

/**
 * 두 노드 사이 합성저항(저항계처럼 1 A를 흘려 전압을 잰다).
 * 전지는 기전력을 0으로 두고 내부저항만, 축전기는 직류라 열린 회로, 고장 난 소자는 없음으로 본다.
 * 이어지지 않았으면 Infinity.
 */
export function equivalentResistance(c: Circuit, nodeA: number, nodeB: number): number {
  if (nodeA === nodeB) return 0;
  const count = c.netlist.nodeCount;
  const unknownOf = new Int32Array(count);
  let n = 0;
  for (let i = 0; i < count; i++) unknownOf[i] = i === nodeB ? -1 : n++;
  const m = new Float64Array(n * n);
  const rhs = new Float64Array(n);
  const s = new Stamper(n, m, rhs, unknownOf, 1);
  for (let i = 0; i < n; i++) m[i * n + i]! += GMIN;
  for (const el of c.elements) {
    if (el instanceof Capacitor) continue;
    el.stampMatrix(s);
  }
  rhs[unknownOf[nodeA]!] = 1;
  const x = new Float64Array(n);
  new DenseLU(m, n).solve(rhs, x);
  const r = x[unknownOf[nodeA]!]!;
  return r > OPEN_OHMS ? Infinity : r;
}
