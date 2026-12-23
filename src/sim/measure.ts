import type { AnyElement, Circuit } from './circuit';
import { GMIN, METER_R } from './constants';
import { Battery } from './elements/battery';
import { Bulb } from './elements/bulb';
import { Capacitor } from './elements/capacitor';
import { Resistor } from './elements/resistor';
import { DenseLU } from './lu';
import { Stamper } from './stamper';

/** 이보다 크면 두 단자가 이어지지 않은 것으로 본다 Ω */
export const OPEN_OHMS = 1e6;

/** 저항계로 잰 결과. currents = 1 A를 흘렸을 때 소자마다 흐르는 전류(a → b) */
export interface OhmmeterReading {
  ohms: number;
  currents: Map<string, number>;
}

/**
 * 두 노드 사이 합성저항(저항계처럼 1 A를 흘려 전압을 잰다).
 * 전지는 기전력을 0으로 두고 내부저항만, 축전기는 직류라 열린 회로, 고장 난 소자는 없음으로 본다.
 * 이어지지 않았으면 Infinity.
 */
export function equivalentResistance(c: Circuit, nodeA: number, nodeB: number): number {
  return ohmmeter(c, nodeA, nodeB).ohms;
}

/** 합성저항과 함께, 저항계의 전류가 어느 소자를 지나는지도 구한다(아케이드에서 사라질 범위). */
export function ohmmeter(c: Circuit, nodeA: number, nodeB: number): OhmmeterReading {
  const currents = new Map<string, number>();
  if (nodeA === nodeB) return { ohms: 0, currents };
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
  if (r > OPEN_OHMS) return { ohms: Infinity, currents };
  const volts = (node: number) => (node === nodeB ? 0 : x[unknownOf[node]!]!);
  for (const el of c.elements) {
    if (el.failed || el instanceof Capacitor) continue;
    currents.set(el.id, (volts(el.a) - volts(el.b)) * conductance(el));
  }
  return { ohms: r, currents };
}

function conductance(el: AnyElement): number {
  if (el instanceof Resistor) return 1 / el.ohms;
  if (el instanceof Bulb) return 1 / el.ohms;
  if (el instanceof Battery) return 1 / el.r;
  return 1 / METER_R;
}
