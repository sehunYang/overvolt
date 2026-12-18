import { describe, expect, it } from 'vitest';
import { Battery, Bulb, Circuit, Meter, Resistor, type PartSpec } from '../../src/sim';
import { BoardBuilder, relErr, ring } from './board';

const TOL = 1e-3; // 손 계산과 오차 0.1% 이내 (M1 12/21 완료 기준)

const battery = (x: number, y: number, emf: number, r = 0.1, extra: Partial<PartSpec> = {}) =>
  ({ id: 'E', kind: 'battery', emf, r, x, y, orient: 'v', ...extra }) as PartSpec;

/** 3×3 고리: 왼쪽 전지(위가 +), 위 가운데 전류계, 오른쪽 저항 */
function seriesLoop(emf: number, ohms: number, r = 0.1) {
  return new BoardBuilder(3, 3)
    .part(battery(0, 1, emf, r))
    .part({ id: 'A1', kind: 'ammeter', x: 1, y: 0, orient: 'h' })
    .part({ id: 'R', kind: 'resistor', ohms, ratedPower: 100, x: 2, y: 1, orient: 'v' })
    .path(...ring(0, 0, 2, 2))
    .build();
}

/** 4×3: 왼쪽 전지, 오른쪽 R1, 가운데 세로 가지 R2, 위 가운데(1,0)에 직렬 R3(없으면 도선) */
function parallel(r1: number, r2: number, r3?: number) {
  const b = new BoardBuilder(4, 3)
    .part(battery(0, 1, 10))
    .part({ id: 'R1', kind: 'resistor', ohms: r1, ratedPower: 100, x: 3, y: 1, orient: 'v' })
    .part({ id: 'R2', kind: 'resistor', ohms: r2, ratedPower: 100, x: 2, y: 1, orient: 'v' })
    .path(...ring(0, 0, 3, 2))
    .path([2, 0], [2, 1], [2, 2]);
  if (r3 !== undefined)
    b.part({ id: 'R3', kind: 'resistor', ohms: r3, ratedPower: 100, x: 1, y: 0, orient: 'h' });
  return b.build();
}

describe('직류 해석 — 손 계산과 비교', () => {
  it('직렬: 6 V(r 0.1 Ω) + 12 Ω → I = 6/12.1 A', () => {
    const c = new Circuit(seriesLoop(6, 12));
    c.step();
    const I = 6 / 12.1;
    expect(relErr((c.get('A1') as Meter).current, I)).toBeLessThan(TOL);
    expect(relErr((c.get('E') as Battery).output, I)).toBeLessThan(TOL);
    expect(relErr((c.get('R') as Resistor).voltage, 12 * I)).toBeLessThan(TOL);
  });

  it('전류계 방향: +극에서 나온 전류가 a(왼쪽)로 들어가면 양수', () => {
    const c = new Circuit(seriesLoop(6, 12));
    c.step();
    expect((c.get('A1') as Meter).current).toBeGreaterThan(0);
  });

  it('병렬: 10 Ω ∥ 10 Ω = 5 Ω', () => {
    const c = new Circuit(parallel(10, 10));
    c.step();
    const I = 10 / 5.1;
    expect(relErr((c.get('E') as Battery).output, I)).toBeLessThan(TOL);
    expect(relErr((c.get('R1') as Resistor).current, I / 2)).toBeLessThan(TOL);
  });

  it('혼합: (10 Ω ∥ 10 Ω) + 10 Ω = 15 Ω', () => {
    const c = new Circuit(parallel(10, 10, 10));
    c.step();
    expect(relErr((c.get('E') as Battery).output, 10 / 15.1)).toBeLessThan(TOL);
  });

  it('키르히호프 전류 법칙: 접합점에 들어오는 전류 = 나가는 전류', () => {
    const c = new Circuit(parallel(7, 13, 3));
    c.step();
    const out = (c.get('E') as Battery).output;
    const i1 = (c.get('R1') as Resistor).current;
    const i2 = (c.get('R2') as Resistor).current;
    const i3 = (c.get('R3') as Resistor).current;
    // gmin(1e-9 S) 누설만큼의 차이만 허용
    expect(relErr(i1 + i2, out)).toBeLessThan(1e-6);
    expect(relErr(i3, out)).toBeLessThan(1e-6);
  });

  it('전압 분배: 12 V, 8 Ω : 4 Ω → 전압계 = 4·12/12.1 V', () => {
    const board = new BoardBuilder(4, 5)
      .part(battery(0, 2, 12))
      .part({ id: 'R8', kind: 'resistor', ohms: 8, ratedPower: 100, x: 2, y: 1, orient: 'v' })
      .part({ id: 'R4', kind: 'resistor', ohms: 4, ratedPower: 100, x: 2, y: 3, orient: 'v' })
      .part({ id: 'V1', kind: 'voltmeter', x: 3, y: 3, orient: 'v' })
      .path(...ring(0, 0, 2, 4))
      .path([2, 2], [3, 2], [3, 3], [3, 4], [2, 4])
      .build();
    const c = new Circuit(board);
    c.step();
    const v = c.voltmeter('V1');
    expect(v.floating).toBe(false);
    expect(relErr(v.volts, (4 * 12) / 12.1)).toBeLessThan(TOL);
  });

  it('열린 회로: 전류 0, 끊긴 자리의 전압계는 기전력을 읽는다', () => {
    // 고리 + 스위치 옆 전압계 가지: (2,1)→(3,1)→V1→(3,3)→(2,3)
    const board = new BoardBuilder(4, 4)
      .part(battery(0, 1, 6))
      .part({ id: 'R', kind: 'resistor', ohms: 12, x: 1, y: 0, orient: 'h' })
      .part({ id: 'S', kind: 'switch', closed: false, x: 2, y: 2, orient: 'v' })
      .part({ id: 'V1', kind: 'voltmeter', x: 3, y: 2, orient: 'v' })
      .path(...ring(0, 0, 2, 3))
      .path([2, 1], [3, 1], [3, 2], [3, 3], [2, 3])
      .build();
    const c = new Circuit(board);
    c.step();
    expect(Math.abs((c.get('E') as Battery).output)).toBeLessThan(1e-6);
    const v = c.voltmeter('V1');
    expect(v.floating).toBe(false);
    expect(relErr(v.volts, 6)).toBeLessThan(TOL);
  });

  it('아무 데도 이어지지 않은 전압계는 floating', () => {
    const c = new Circuit(
      new BoardBuilder(2, 1).part({ id: 'V1', kind: 'voltmeter', x: 0, y: 0, orient: 'h' }).build(),
    );
    c.step();
    expect(c.voltmeter('V1')).toEqual({ volts: 0, floating: true });
  });

  it('전류계 두 개 병렬: 행렬이 특이해지지 않고 전류를 반씩 나눈다', () => {
    // 아래 두 줄에 전류계를 하나씩: (0,2)–A2–(2,2), (0,3)–A1–(2,3)
    const b2 = new BoardBuilder(4, 4)
      .part(battery(0, 1, 6))
      .part({ id: 'R', kind: 'resistor', ohms: 12, ratedPower: 100, x: 1, y: 0, orient: 'h' })
      .part({ id: 'A1', kind: 'ammeter', x: 1, y: 3, orient: 'h' })
      .part({ id: 'A2', kind: 'ammeter', x: 1, y: 2, orient: 'h' })
      .path(...ring(0, 0, 2, 3))
      .path([0, 3], [0, 2], [1, 2], [2, 2], [2, 3])
      .build();
    const c = new Circuit(b2);
    c.step();
    const a1 = (c.get('A1') as Meter).current;
    const a2 = (c.get('A2') as Meter).current;
    expect(Number.isFinite(a1)).toBe(true);
    expect(relErr(Math.abs(a1) + Math.abs(a2), 6 / 12.1)).toBeLessThan(TOL);
    expect(relErr(Math.abs(a1), Math.abs(a2))).toBeLessThan(1e-6);
  });

  it('내부저항: 큰 전류를 뽑으면 단자 전압이 떨어진다', () => {
    const c = new Circuit(seriesLoop(6, 5, 1));
    c.step();
    expect(relErr((c.get('E') as Battery).terminalVoltage, 5)).toBeLessThan(TOL);
    c.setBoard(seriesLoop(6, 1, 1));
    c.step();
    expect(relErr((c.get('E') as Battery).terminalVoltage, 3)).toBeLessThan(TOL);
  });
});

describe('휘트스톤 다리 (검류계 전류)', () => {
  function bridge(r1: number, r2: number, r3: number, r4: number) {
    const R = (id: string, ohms: number, x: number, y: number): PartSpec => ({
      id,
      kind: 'resistor',
      ohms,
      ratedPower: 100,
      x,
      y,
      orient: 'v',
    });
    return new BoardBuilder(5, 5)
      .part(battery(0, 2, 6, 0.001))
      .part(R('R1', r1, 2, 1))
      .part(R('R2', r2, 2, 3))
      .part(R('R3', r3, 4, 1))
      .part(R('R4', r4, 4, 3))
      .part({ id: 'G', kind: 'galvanometer', x: 3, y: 2, orient: 'h' })
      .path(...ring(0, 0, 4, 4))
      .path([2, 0], [2, 1], [2, 2], [2, 3], [2, 4])
      .path([2, 2], [3, 2], [4, 2])
      .build();
  }

  it('평형 R1/R2 = R3/R4 → 검류계 0', () => {
    const c = new Circuit(bridge(10, 20, 30, 60));
    c.step();
    // gmin 누설 수준(nA)만 남는다
    expect(Math.abs((c.get('G') as Meter).current)).toBeLessThan(1e-6);
  });

  it('비평형: 테브난 등가로 계산한 전류와 일치', () => {
    const [r1, r2, r3, r4] = [10, 20, 30, 50];
    const c = new Circuit(bridge(r1, r2, r3, r4));
    c.step();
    const V = 6;
    const vth = V * (r2 / (r1 + r2) - r4 / (r3 + r4));
    const rth = (r1 * r2) / (r1 + r2) + (r3 * r4) / (r3 + r4);
    // 전지 내부저항 1 mΩ 때문에 아주 조금 어긋난다 → 0.1%
    expect(relErr((c.get('G') as Meter).current, vth / rth)).toBeLessThan(TOL);
  });
});

describe('전구 밝기', () => {
  const bulb = (id: string, x: number, y: number, orient: 'h' | 'v'): PartSpec => ({
    id,
    kind: 'bulb',
    ohms: 12,
    ratedPower: 3,
    x,
    y,
    orient,
  });

  it('6 V에서 12 Ω·3 W 전구 2개: 직렬 25%, 병렬 100%', () => {
    const series = new BoardBuilder(3, 3)
      .part(battery(0, 1, 6, 0.001))
      .part(bulb('B1', 1, 0, 'h'))
      .part(bulb('B2', 2, 1, 'v'))
      .path(...ring(0, 0, 2, 2))
      .build();
    const cs = new Circuit(series);
    cs.step();
    expect((cs.get('B1') as Bulb).brightness).toBeCloseTo(0.25, 3);

    const par = new BoardBuilder(4, 3)
      .part(battery(0, 1, 6, 0.001))
      .part(bulb('B1', 3, 1, 'v'))
      .part(bulb('B2', 2, 1, 'v'))
      .path(...ring(0, 0, 3, 2))
      .path([2, 0], [2, 1], [2, 2])
      .build();
    const cp = new Circuit(par);
    cp.step();
    expect((cp.get('B1') as Bulb).brightness).toBeCloseTo(1, 2);
    expect((cp.get('B2') as Bulb).brightness).toBeCloseTo(1, 2);
  });
});

describe('큰 회로', () => {
  it('노드 150개 격자도 풀린다(전지 전력 = 저항 전력 합)', async () => {
    const { resistorMesh } = await import('./mesh');
    const c = new Circuit(resistorMesh(15, 10));
    c.step();
    expect(c.netlist.nodeCount).toBe(150);
    let sum = 0;
    for (const p of c.boardSpec.parts) {
      const el = c.get(p.id);
      if (el instanceof Resistor) sum += el.power;
    }
    const e = c.get('E') as Battery;
    const delivered = e.output * e.terminalVoltage;
    expect(relErr(sum, delivered)).toBeLessThan(1e-6);
  });
});

describe('합성저항 측정 (resistance 목표)', () => {
  it('전지 단자 사이: 10 Ω ∥ 10 Ω ∥ 전지 내부저항 0.1 Ω', async () => {
    const { equivalentResistance } = await import('../../src/sim');
    const c = new Circuit(parallel(10, 10));
    c.step();
    const e = c.get('E') as Battery;
    const r = equivalentResistance(c, e.a, e.b);
    expect(relErr(r, 1 / (1 / 5 + 1 / 0.1))).toBeLessThan(1e-6);
  });

  it('이어지지 않으면 Infinity, 같은 노드면 0', async () => {
    const { equivalentResistance } = await import('../../src/sim');
    const c = new Circuit(
      new BoardBuilder(3, 1)
        .part({ id: 'R', kind: 'resistor', ohms: 10, x: 1, y: 0, orient: 'h' })
        .path([0, 0], [1, 0], [2, 0])
        .build(),
    );
    c.step();
    const el = c.get('R')!;
    expect(relErr(equivalentResistance(c, el.a, el.b), 10)).toBeLessThan(1e-6);
    c.setBoard(new BoardBuilder(3, 1).path([0, 0], [1, 0]).path([2, 0], [1, 0]).build());
    expect(equivalentResistance(c, 0, 0)).toBe(0);
  });
});
