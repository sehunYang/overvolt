import { describe, expect, it } from 'vitest';
import { Battery, Bulb, Capacitor, Circuit, Resistor, type PartSpec } from '../../src/sim';
import { BoardBuilder, relErr, ring } from './board';

/** x·y·orient 없이 소자 종류별 필드를 받는다 */
type Load = PartSpec extends infer P
  ? P extends PartSpec
    ? Omit<P, 'x' | 'y' | 'orient'>
    : never
  : never;

const battery = (emf: number, r: number, extra: Partial<PartSpec> = {}) =>
  ({ id: 'E', kind: 'battery', emf, r, x: 0, y: 1, orient: 'v', ...extra }) as PartSpec;

/** 3×3 고리: 왼쪽 전지, 위 가운데 load1, 오른쪽 load2(없으면 도선) */
function loop(bat: PartSpec, load1?: Load, load2?: Load) {
  const b = new BoardBuilder(3, 3).part(bat).path(...ring(0, 0, 2, 2));
  if (load1) b.part({ ...load1, x: 1, y: 0, orient: 'h' } as PartSpec);
  if (load2) b.part({ ...load2, x: 2, y: 1, orient: 'v' } as PartSpec);
  return b.build();
}

describe('저항 열 모델', () => {
  // 10 Ω, 정격 1 W. 전지 내부저항 1 mΩ → 전력 오차 0.02%
  const at = (ratio: number) =>
    loop(battery(Math.sqrt(ratio * 10), 0.001), {
      id: 'R',
      kind: 'resistor',
      ohms: 10,
      ratedPower: 1,
    });

  it('정격 110%는 60초를 버틴다', () => {
    const c = new Circuit(at(1.1));
    c.run(60);
    const r = c.get('R') as Resistor;
    expect(r.failed).toBe(false);
    expect(r.heat).toBeCloseTo(1.1 / 1.2, 2);
    expect(c.drainEvents()).toEqual([]);
  });

  it('정격 300%는 약 1.5초 만에 소손된다', () => {
    const c = new Circuit(at(3));
    c.run(3);
    const ev = c.drainEvents();
    expect(ev).toHaveLength(1);
    expect(ev[0]).toMatchObject({ type: 'burnout', id: 'R', kind: 'resistor' });
    // t = −τ·ln(1 − 1.2/3) = 1.532 s
    expect(ev[0]!.t).toBeGreaterThan(1.5);
    expect(ev[0]!.t).toBeLessThan(1.56);
  });

  it('초과 정도가 클수록 빨리 탄다(150% > 200% > 300%)', () => {
    const burnTime = (ratio: number) => {
      const c = new Circuit(at(ratio));
      c.run(20);
      return c.drainEvents()[0]!.t;
    };
    const t150 = burnTime(1.5);
    const t200 = burnTime(2);
    const t300 = burnTime(3);
    expect(t150).toBeGreaterThan(t200);
    expect(t200).toBeGreaterThan(t300);
    expect(relErr(t150, -3 * Math.log(1 - 1.2 / 1.5))).toBeLessThan(0.01);
  });

  it('소손된 저항은 열린 회로가 된다', () => {
    const c = new Circuit(at(3));
    c.run(2);
    expect((c.get('R') as Resistor).current).toBe(0);
    expect(Math.abs((c.get('E') as Battery).output)).toBeLessThan(1e-6);
  });

  it('과열 칸(열 배수 2)에서는 정격 110%도 소손된다', () => {
    const c = new Circuit(at(1.1));
    c.setHeatMultiplier('R', 2);
    c.run(10);
    const ev = c.drainEvents();
    expect(ev).toHaveLength(1);
    // 정상 상태 heat = 2.2/1.2 → t = −τ·ln(1 − 1.2/2.2) = 2.365 s
    expect(relErr(ev[0]!.t, -3 * Math.log(1 - 1.2 / 2.2))).toBeLessThan(0.01);
  });

  it('식으면 열이 빠진다', () => {
    const c = new Circuit(at(1));
    c.run(10);
    const hot = (c.get('R') as Resistor).heat;
    c.setBoard(loop(battery(0, 0.001), { id: 'R', kind: 'resistor', ohms: 10, ratedPower: 1 }));
    c.run(3); // τ = 3 s → e^-1
    expect(relErr((c.get('R') as Resistor).heat, hot * Math.exp(-1))).toBeLessThan(0.01);
  });
});

describe('전구 소손', () => {
  it('정격 150%를 넘으면 필라멘트가 끊어진다', () => {
    // 6 V, 12 Ω → 3 W, 정격 1 W → 300%
    const c = new Circuit(
      loop(battery(6, 0.001), { id: 'B', kind: 'bulb', ohms: 12, ratedPower: 1 }),
    );
    c.step();
    expect(c.drainEvents()).toMatchObject([{ type: 'burnout', id: 'B' }]);
    c.step();
    expect((c.get('B') as Bulb).brightness).toBe(0);
    expect(Math.abs((c.get('E') as Battery).output)).toBeLessThan(1e-6);
  });

  it('140%는 버틴다', () => {
    const c = new Circuit(
      loop(battery(Math.sqrt(1.4 * 12), 0.001), { id: 'B', kind: 'bulb', ohms: 12, ratedPower: 1 }),
    );
    c.run(5);
    expect((c.get('B') as Bulb).failed).toBe(false);
  });
});

describe('전지', () => {
  it('단락: 정격 전류 초과가 2초 이어지면 폭발한다', () => {
    const c = new Circuit(loop(battery(6, 0.1)));
    c.run(1.99);
    expect(c.drainEvents()).toEqual([]);
    expect((c.get('E') as Battery).output).toBeCloseTo(60, 6);
    c.run(0.02);
    const ev = c.drainEvents();
    expect(ev).toMatchObject([{ type: 'explode', id: 'E', kind: 'battery' }]);
    expect(ev[0]!.t).toBeCloseTo(2, 3);
    c.step();
    expect((c.get('E') as Battery).output).toBe(0);
  });

  it('과전류가 중간에 끊기면 타이머가 다시 0부터', () => {
    const short = loop(battery(6, 0.1));
    const ok = loop(battery(6, 0.1), { id: 'R', kind: 'resistor', ohms: 10, ratedPower: 100 });
    const c = new Circuit(short);
    c.run(1.5);
    c.setBoard(ok);
    c.run(0.5);
    c.setBoard(short);
    c.run(1.5);
    expect(c.drainEvents()).toEqual([]);
  });

  it('용량: 방전되면 기전력이 떨어지고 전류가 멎는다', () => {
    // 6 V, 6 Ω(+0.1) → 약 0.98 A, 용량 10 A·s → 약 10초
    const c = new Circuit(
      loop(battery(6, 0.1, { capacity: 10 }), {
        id: 'R',
        kind: 'resistor',
        ohms: 6,
        ratedPower: 100,
      }),
    );
    c.run(5);
    const e = c.get('E') as Battery;
    expect(e.emf).toBe(6);
    expect(e.charge).toBeCloseTo(1 - (5 * 6) / 6.1 / 10, 3);
    c.run(30);
    expect(e.charge).toBeLessThan(0.1);
    expect(e.output).toBeLessThan(0.05);
  });
});

describe('축전기 (후진 오일러)', () => {
  it('RC 충전: t = τ에서 63.2% ± 0.5%, 5τ에서 99% 이상', () => {
    // 10 V, R = 1 kΩ, C = 1 mF → τ ≈ 1 s
    const c = new Circuit(
      loop(
        battery(10, 0.001),
        { id: 'R', kind: 'resistor', ohms: 1000, ratedPower: 100 },
        { id: 'C', kind: 'capacitor', farads: 1e-3, ratedVoltage: 16 },
      ),
    );
    const tau = 1000.001 * 1e-3;
    c.run(tau);
    const cap = c.get('C') as Capacitor;
    expect(Math.abs(cap.voltage / 10 - (1 - Math.exp(-1)))).toBeLessThan(0.005);
    c.run(4 * tau);
    expect(cap.voltage / 10).toBeGreaterThan(0.99);
    expect(cap.energy).toBeCloseTo(0.5 * 1e-3 * cap.voltage ** 2, 9);
  });

  it('정격전압 초과 → 폭발', () => {
    const c = new Circuit(
      loop(
        battery(10, 0.001),
        { id: 'R', kind: 'resistor', ohms: 100, ratedPower: 100 },
        { id: 'C', kind: 'capacitor', farads: 1e-3, ratedVoltage: 5 },
      ),
    );
    c.run(1);
    expect(c.drainEvents()).toMatchObject([{ type: 'explode', id: 'C' }]);
  });

  it('전지가 끊기면 충전된 축전기가 전구에 전류를 공급한다', () => {
    // 위: 전지 → 스위치 → 접합점 → (축전기 ∥ 전구)
    const board = (closed: boolean) =>
      new BoardBuilder(4, 3)
        .part(battery(6, 0.1))
        .part({ id: 'S', kind: 'switch', closed, x: 1, y: 0, orient: 'h' })
        .part({
          id: 'C',
          kind: 'capacitor',
          farads: 0.1,
          ratedVoltage: 16,
          x: 2,
          y: 1,
          orient: 'v',
        })
        .part({ id: 'B', kind: 'bulb', ohms: 12, ratedPower: 3, x: 3, y: 1, orient: 'v' })
        .path(...ring(0, 0, 3, 2))
        .path([2, 0], [2, 1], [2, 2])
        .build();
    const c = new Circuit(board(true));
    c.run(3);
    const bulb = c.get('B') as Bulb;
    const v0 = (c.get('C') as Capacitor).voltage;
    expect(v0).toBeGreaterThan(5.9);

    c.setBoard(board(false)); // 상태(축전기 전압)는 이어진다
    c.step();
    expect((c.get('E') as Battery).output).toBeCloseTo(0, 6);
    expect(relErr(bulb.current, v0 / 12)).toBeLessThan(0.01);
    c.run(1.2 - 1e-3); // 방전 τ = 12 Ω × 0.1 F = 1.2 s
    expect(relErr(bulb.current, (v0 / 12) * Math.exp(-1))).toBeLessThan(0.01);
  });
});

describe('가변저항', () => {
  it('값을 바꾸면 전류가 바뀌고, 범위(0~100 Ω) 밖은 잘린다', () => {
    const board = (ohms: number) =>
      loop(battery(10, 0.1), { id: 'P', kind: 'rheostat', ohms, ratedPower: 1000 });
    const c = new Circuit(board(20));
    c.step();
    expect(relErr((c.get('E') as Battery).output, 10 / 20.1)).toBeLessThan(1e-3);
    c.setBoard(board(500));
    c.step();
    expect(relErr((c.get('E') as Battery).output, 10 / 100.1)).toBeLessThan(1e-3);
    expect((c.get('P') as Resistor).ohms).toBe(100);
  });

  it('미지 저항(hidden)은 계산에 영향이 없다', () => {
    const c = new Circuit(
      loop(battery(6, 0.1), { id: 'X', kind: 'resistor', ohms: 12, hidden: true, ratedPower: 100 }),
    );
    c.step();
    expect(relErr((c.get('E') as Battery).output, 6 / 12.1)).toBeLessThan(1e-3);
  });
});
