import type { AnyElement, Circuit } from '../circuit';
import { Battery } from '../elements/battery';
import { Bulb } from '../elements/bulb';
import { Meter } from '../elements/meter';
import { Resistor } from '../elements/resistor';
import { ACTIVE_RATIO, MIN_CURRENT } from './active';

/** 평형이 이만큼 이어지면 WHEATSTONE BALANCED (spec 5장) s */
export const WHEATSTONE_HOLD = 1;

type Arm = Resistor | Bulb;

/**
 * 휘트스톤 다리 한 개.
 *        A (높은 전위)
 *      r1 ╱  ╲ r3
 *       C ─G─ D
 *      r2 ╲  ╱ r4
 *        B
 * 평형 조건: r1/r2 = r3/r4
 */
export interface WheatstoneMatch {
  galvanometer: string;
  /** [r1 A–C, r2 C–B, r3 A–D, r4 D–B] 요소 id */
  arms: [string, string, string, string];
  /** 각 팔의 저항 Ω (전구는 저항값) */
  ohms: [number, number, number, number];
  nodes: { A: number; B: number; C: number; D: number };
  /** 검류계 전류 A (C → D 양수) */
  galvanometerCurrent: number;
  /** 다리로 들어가는 총전류 A (A 노드의 두 팔 합) */
  bridgeCurrent: number;
  /** |I_G| < 총전류 1% 이고 네 팔 모두 전류가 흐른다 (이 순간) */
  balanced: boolean;
}

const isArm = (el: AnyElement): el is Arm => el instanceof Resistor || el instanceof Bulb;
const armOhms = (el: Arm): number =>
  el instanceof Resistor ? el.ohms : el.current === 0 ? 0 : el.voltage / el.current;

/**
 * 넷리스트 그래프에서 휘트스톤 다리를 찾는다 (spec 5장 판정 알고리즘).
 * 1. 검류계 G가 노드 C, D 사이에 있다.
 * 2. C에는 G 말고 저항류(저항·가변저항·미지 저항·전구) 요소가 정확히 2개, 서로 다른 노드 A, B로 간다.
 * 3. D도 같은 A, B로 저항류 요소가 하나씩 간다(D에도 G 말고 다른 요소는 없다).
 * 4. C, D를 빼고 보면 A와 B가 전지를 지나는 경로로 이어져 있다(A–B 사이에 전원).
 * 5. 평형: |I_G| < 다리 총전류의 1%, 네 팔 모두 전류가 흐름. 1초 유지는 WheatstoneTracker가 센다.
 */
export function findWheatstone(c: Circuit): WheatstoneMatch[] {
  const live = c.elements.filter((e) => !e.failed && e.a !== e.b);
  const at = new Map<number, AnyElement[]>();
  for (const el of live) {
    for (const n of [el.a, el.b]) {
      let list = at.get(n);
      if (!list) at.set(n, (list = []));
      list.push(el);
    }
  }
  const other = (el: AnyElement, n: number) => (el.a === n ? el.b : el.a);
  const matches: WheatstoneMatch[] = [];

  for (const g of live) {
    if (!(g instanceof Meter) || g.kind !== 'galvanometer') continue;
    const C = g.a;
    const D = g.b;
    const armsAt = (n: number): Arm[] | null => {
      const rest = (at.get(n) ?? []).filter((e) => e !== g);
      if (rest.length !== 2 || !rest.every(isArm)) return null;
      return rest as Arm[];
    };
    const cArms = armsAt(C);
    const dArms = armsAt(D);
    if (!cArms || !dArms) continue;
    const cEnds = cArms.map((e) => other(e, C));
    const dEnds = dArms.map((e) => other(e, D));
    const [P, Q] = cEnds as [number, number];
    if (P === Q || P === D || Q === D || P === C || Q === C) continue;
    // D의 두 팔이 같은 P, Q로 가야 한다(순서 무관)
    let dToP: Arm;
    let dToQ: Arm;
    if (dEnds[0] === P && dEnds[1] === Q) [dToP, dToQ] = dArms as [Arm, Arm];
    else if (dEnds[0] === Q && dEnds[1] === P) [dToQ, dToP] = dArms as [Arm, Arm];
    else continue;
    if (!poweredBetween(live, P, Q, C, D)) continue;

    // A = 높은 전위
    const swap = c.nodeV[Q]! > c.nodeV[P]!;
    const A = swap ? Q : P;
    const B = swap ? P : Q;
    const cToP = cArms[0]!;
    const cToQ = cArms[1]!;
    const r1 = swap ? cToQ : cToP; // A–C
    const r2 = swap ? cToP : cToQ; // C–B
    const r3 = swap ? dToQ : dToP; // A–D
    const r4 = swap ? dToP : dToQ; // D–B
    const bridgeCurrent = Math.abs(r1.current) + Math.abs(r3.current);
    const ig = g.a === C ? g.current : -g.current;
    const armLimit = ACTIVE_RATIO * bridgeCurrent;
    const balanced =
      bridgeCurrent > MIN_CURRENT &&
      Math.abs(ig) < ACTIVE_RATIO * bridgeCurrent &&
      [r1, r2, r3, r4].every((r) => Math.abs(r.current) > armLimit);
    matches.push({
      galvanometer: g.id,
      arms: [r1.id, r2.id, r3.id, r4.id],
      ohms: [armOhms(r1), armOhms(r2), armOhms(r3), armOhms(r4)],
      nodes: { A, B, C, D },
      galvanometerCurrent: ig,
      bridgeCurrent,
      balanced,
    });
  }
  return matches;
}

/** C, D 노드를 지나지 않고 A에서 B로 가는 경로 중 전지를 지나는 것이 있는가. */
function poweredBetween(
  live: readonly AnyElement[],
  A: number,
  B: number,
  C: number,
  D: number,
): boolean {
  const edges = live.filter((e) => e.a !== C && e.b !== C && e.a !== D && e.b !== D);
  // 전지 하나를 골라, 그 전지를 빼고 A–(전지 한쪽)과 (전지 다른 쪽)–B가 서로 다른 길로 이어지는지 보면
  // 경로가 전지를 지나는지 알 수 있다. 회로가 작으므로 전지마다 두 번 탐색한다.
  const reach = (start: number, skip: AnyElement): Set<number> => {
    const seen = new Set([start]);
    const stack = [start];
    while (stack.length) {
      const n = stack.pop()!;
      for (const e of edges) {
        if (e === skip) continue;
        const m = e.a === n ? e.b : e.b === n ? e.a : -1;
        if (m >= 0 && !seen.has(m) && m !== C && m !== D) {
          seen.add(m);
          stack.push(m);
        }
      }
    }
    return seen;
  };
  for (const bat of edges) {
    if (!(bat instanceof Battery)) continue;
    const fromA = reach(A, bat);
    const fromB = reach(B, bat);
    if ((fromA.has(bat.a) && fromB.has(bat.b)) || (fromA.has(bat.b) && fromB.has(bat.a))) {
      return true;
    }
  }
  return false;
}

/**
 * 평형이 WHEATSTONE_HOLD초 이어지면 한 번 알린다. 평형이 깨지면 다시 셀 수 있다.
 * 매 스텝(또는 매 게임 틱) 시뮬레이션 시간 dt와 함께 부른다.
 */
export class WheatstoneTracker {
  private readonly held = new Map<string, number>();
  private readonly fired = new Set<string>();

  /** 이번에 막 평형이 확정된 다리들 */
  update(c: Circuit, dt: number): WheatstoneMatch[] {
    const out: WheatstoneMatch[] = [];
    const seen = new Set<string>();
    for (const m of findWheatstone(c)) {
      const key = m.galvanometer;
      seen.add(key);
      if (!m.balanced) {
        this.held.delete(key);
        this.fired.delete(key);
        continue;
      }
      const t = (this.held.get(key) ?? 0) + dt;
      this.held.set(key, t);
      if (t >= WHEATSTONE_HOLD - 1e-9 && !this.fired.has(key)) {
        this.fired.add(key);
        out.push(m);
      }
    }
    for (const key of [...this.held.keys()]) {
      if (!seen.has(key)) {
        this.held.delete(key);
        this.fired.delete(key);
      }
    }
    return out;
  }

  /** 지금까지 평형이 이어진 시간 s (진행 표시용) */
  heldTime(galvanometer: string): number {
    return this.held.get(galvanometer) ?? 0;
  }
}
