import { describe, expect, it } from 'vitest';
import {
  activeGroups,
  Circuit,
  complexity,
  findWheatstone,
  loopCount,
  junctionCount,
  structureGrade,
  WheatstoneTracker,
  type BoardSpec,
  type Edge,
  type PartSpec,
} from '../../src/sim';
import { BoardBuilder, ring } from './board';

const E = (x: number, y: number, emf = 6): PartSpec => ({
  id: 'E',
  kind: 'battery',
  emf,
  r: 0.01,
  x,
  y,
  orient: 'v',
});
const R = (id: string, ohms: number, x: number, y: number, orient: 'h' | 'v' = 'v'): PartSpec => ({
  id,
  kind: 'resistor',
  ohms,
  ratedPower: 1000,
  x,
  y,
  orient,
});

function solved(board: BoardSpec): Circuit {
  const c = new Circuit(board);
  c.step();
  return c;
}

/** 전류가 흐르는 덩어리가 하나뿐인 회로의 복잡도 */
function analyze(board: BoardSpec) {
  const groups = activeGroups(solved(board));
  expect(groups).toHaveLength(1);
  return complexity(groups[0]!.elements);
}

// ── 순수 그래프 ──────────────────────────────────────────────
const edges = (...pairs: [number, number][]): Edge[] =>
  pairs.map(([a, b], i) => ({ id: `e${i}`, a, b }));

describe('그래프 지표', () => {
  it('고리 수 = 요소 − 노드 + 성분', () => {
    expect(loopCount(edges([0, 1], [1, 0]))).toBe(1);
    expect(loopCount(edges([0, 1], [1, 2], [2, 0], [0, 2]))).toBe(2);
    expect(loopCount(edges([0, 1], [2, 3]))).toBe(0); // 나무 두 개
    expect(loopCount(edges([0, 0]))).toBe(0); // 자기 고리는 세지 않음
  });

  it('접합점 = 차수 3 이상 노드', () => {
    expect(junctionCount(edges([0, 1], [1, 2], [2, 0]))).toBe(0);
    expect(junctionCount(edges([0, 1], [0, 1], [0, 1]))).toBe(2);
  });

  it('구조 등급: 직렬·병렬 축약', () => {
    // 전원 단자 s=0, t=9
    expect(structureGrade(edges([0, 9]), 0, 9).grade).toBe('simple');
    expect(structureGrade(edges([0, 1], [1, 2], [2, 9]), 0, 9).grade).toBe('series');
    expect(structureGrade(edges([0, 9], [0, 9], [9, 0]), 0, 9).grade).toBe('parallel');
    // (a ∥ (b + c)) + d
    expect(structureGrade(edges([0, 1], [0, 2], [2, 1], [1, 9]), 0, 9).grade).toBe('mixed');
    // 휘트스톤: 0–1, 1–9, 0–2, 2–9, 1–2
    expect(structureGrade(edges([0, 1], [1, 9], [0, 2], [2, 9], [1, 2]), 0, 9).grade).toBe(
      'bridge',
    );
  });

  it('한쪽 끝이 매달린 요소는 등급에 영향이 없다', () => {
    expect(structureGrade(edges([0, 1], [1, 9], [1, 5]), 0, 9).grade).toBe('series');
  });
});

// ── 실제 회로 ─────────────────────────────────────────────────
describe('복잡도 (spec 4.3 ②)', () => {
  it('단순: 전지 + 저항 1개', () => {
    const b = new BoardBuilder(3, 3)
      .part(E(0, 1))
      .part(R('R1', 10, 2, 1))
      .path(...ring(0, 0, 2, 2))
      .build();
    expect(analyze(b)).toEqual({ elementCount: 1, loops: 1, junctions: 0, grade: 'simple' });
  });

  it('직렬: 저항 2개', () => {
    const b = new BoardBuilder(3, 3)
      .part(E(0, 1))
      .part(R('R1', 10, 1, 0, 'h'))
      .part(R('R2', 10, 2, 1))
      .path(...ring(0, 0, 2, 2))
      .build();
    expect(analyze(b)).toMatchObject({ elementCount: 2, loops: 1, grade: 'series' });
  });

  /** 4×3: 왼쪽 전지, R1(오른쪽) ∥ R2(가운데), 선택: 위 직렬 R3 */
  const par = (withR3: boolean) => {
    const b = new BoardBuilder(4, 3)
      .part(E(0, 1))
      .part(R('R1', 10, 3, 1))
      .part(R('R2', 20, 2, 1))
      .path(...ring(0, 0, 3, 2))
      .path([2, 0], [2, 1], [2, 2]);
    if (withR3) b.part(R('R3', 5, 1, 0, 'h'));
    return b.build();
  };

  it('병렬: 고리 2, 접합점 2', () => {
    expect(analyze(par(false))).toEqual({
      elementCount: 2,
      loops: 2,
      junctions: 2,
      grade: 'parallel',
    });
  });

  it('혼합(직병렬)', () => {
    expect(analyze(par(true))).toEqual({ elementCount: 3, loops: 2, junctions: 2, grade: 'mixed' });
  });

  it('전류가 안 흐르는 가지(열린 스위치, 매달린 저항)는 세지 않는다', () => {
    const b = new BoardBuilder(5, 4)
      .part(E(0, 1))
      .part(R('R1', 10, 2, 1))
      // 열린 스위치 가지
      .part({ id: 'S', kind: 'switch', closed: false, x: 3, y: 1, orient: 'v' })
      .part(R('R2', 10, 3, 2))
      // 한쪽만 이어진 저항
      .part(R('R3', 10, 4, 0, 'h'))
      .path(...ring(0, 0, 2, 2))
      .path([2, 0], [3, 0], [3, 1], [3, 2], [3, 3], [2, 3], [2, 2])
      .build();
    const groups = activeGroups(solved(b));
    expect(groups[0]!.elements.map((e) => e.id).sort()).toEqual(['E', 'R1']);
    expect(complexity(groups[0]!.elements).grade).toBe('simple');
  });

  it('전류가 흐르지 않는 회로(전지 없음, 열린 회로)는 덩어리가 없다', () => {
    const b = new BoardBuilder(3, 3)
      .part(E(0, 1))
      .part({ id: 'S', kind: 'switch', closed: false, x: 1, y: 0, orient: 'h' })
      .part(R('R1', 10, 2, 1))
      .path(...ring(0, 0, 2, 2))
      .build();
    expect(activeGroups(solved(b))).toEqual([]);
  });

  it('떨어진 회로 두 개는 덩어리 두 개', () => {
    const b = new BoardBuilder(7, 3)
      .part(E(0, 1))
      .part(R('R1', 10, 2, 1))
      .part({ ...E(4, 1), id: 'E2' })
      .part(R('R2', 10, 6, 1))
      .path(...ring(0, 0, 2, 2))
      .path(...ring(4, 0, 6, 2))
      .build();
    expect(activeGroups(solved(b))).toHaveLength(2);
  });
});

// ── 휘트스톤 ──────────────────────────────────────────────────
interface BridgeOpts {
  ohms?: [number, number, number, number];
  /** C 노드에 저항 하나를 더 붙인다(오탐 케이스) */
  extraAtC?: boolean;
  /** R4 자리를 도선으로(검류계가 R2에 병렬로 걸린 셈, 오탐 케이스) */
  noR4?: boolean;
  /** 전지 대신 도선 */
  noBattery?: boolean;
  /** 검류계 대신 전류계 */
  ammeter?: boolean;
  bulbs?: boolean;
}

/**
 * 5×5 다리. A = 위 줄, B = 아래 줄, C = (2,2), D = (4,2), 검류계 (3,2).
 * 전지 (0,1) 위가 +.
 */
function bridge(o: BridgeOpts = {}): BoardSpec {
  const [r1, r2, r3, r4] = o.ohms ?? [10, 20, 30, 60];
  const arm = (id: string, ohms: number, x: number, y: number): PartSpec =>
    o.bulbs ? { id, kind: 'bulb', ohms, ratedPower: 100, x, y, orient: 'v' } : R(id, ohms, x, y);
  const b = new BoardBuilder(5, 5)
    .part(arm('R1', r1, 2, 1))
    .part(arm('R2', r2, 2, 3))
    .part(arm('R3', r3, 4, 1))
    .part({ id: 'G', kind: o.ammeter ? 'ammeter' : 'galvanometer', x: 3, y: 2, orient: 'h' })
    .path(...ring(0, 0, 4, 4))
    .path([2, 0], [2, 1], [2, 2], [2, 3], [2, 4])
    .path([2, 2], [3, 2], [4, 2]);
  if (!o.noBattery) b.part(E(0, 1));
  if (!o.noR4) b.part(arm('R4', r4, 4, 3));
  if (o.extraAtC) b.part(R('X', 15, 1, 2, 'h')).path([0, 2], [1, 2], [2, 2]);
  return b.build();
}

describe('휘트스톤 판정 (spec 5장)', () => {
  it('평형 다리를 찾고, 팔을 A–C, C–B, A–D, D–B 순서로 돌려준다', () => {
    const m = findWheatstone(solved(bridge()));
    expect(m).toHaveLength(1);
    expect(m[0]).toMatchObject({
      galvanometer: 'G',
      arms: ['R1', 'R2', 'R3', 'R4'],
      ohms: [10, 20, 30, 60],
      balanced: true,
    });
    const [a, b, c, d] = m[0]!.ohms;
    expect(a / b).toBeCloseTo(c / d, 12);
  });

  it('비평형이면 찾되 balanced = false', () => {
    const m = findWheatstone(solved(bridge({ ohms: [10, 20, 30, 50] })));
    expect(m).toHaveLength(1);
    expect(m[0]!.balanced).toBe(false);
    expect(Math.abs(m[0]!.galvanometerCurrent)).toBeGreaterThan(0.01 * m[0]!.bridgeCurrent);
  });

  it('1% 경계: 아주 조금 어긋나면 평형으로 친다, 많이 어긋나면 아니다', () => {
    expect(findWheatstone(solved(bridge({ ohms: [10, 20, 30, 60.3] })))[0]!.balanced).toBe(true);
    expect(findWheatstone(solved(bridge({ ohms: [10, 20, 30, 66] })))[0]!.balanced).toBe(false);
  });

  it('전구 네 개로 만든 다리도 휘트스톤이다', () => {
    const m = findWheatstone(solved(bridge({ bulbs: true, ohms: [12, 12, 12, 12] })));
    expect(m[0]!.balanced).toBe(true);
  });

  it('구조 등급: 평형이어도(검류계 전류 ≈ 0) BRIDGE', () => {
    const c = complexity(activeGroups(solved(bridge()))[0]!.elements);
    expect(c).toEqual({ elementCount: 5, loops: 3, junctions: 4, grade: 'bridge' });
  });

  describe('오탐 없음', () => {
    it('C에 저항이 하나 더 붙어 있으면 아니다', () => {
      expect(findWheatstone(solved(bridge({ extraAtC: true })))).toEqual([]);
    });

    it('검류계가 한 팔에 병렬로 걸린 회로(R4 자리가 도선)는 아니다', () => {
      expect(findWheatstone(solved(bridge({ noR4: true })))).toEqual([]);
    });

    it('A–B 사이에 전원이 없으면 아니다', () => {
      expect(findWheatstone(solved(bridge({ noBattery: true })))).toEqual([]);
    });

    it('검류계가 아니라 전류계면 아니다', () => {
      expect(findWheatstone(solved(bridge({ ammeter: true })))).toEqual([]);
    });

    it('전류가 흐르지 않으면(스위치 열림) 구조는 찾아도 평형이 아니다', () => {
      const b = bridge();
      const open: BoardSpec = {
        ...b,
        wires: b.wires.filter((w) => !(w.x === 1 && w.y === 0)),
        parts: [...b.parts, { id: 'S', kind: 'switch', closed: false, x: 1, y: 0, orient: 'h' }],
      };
      const m = findWheatstone(solved(open));
      expect(m.every((x) => !x.balanced)).toBe(true);
    });

    it('검류계 양 끝이 도선으로 이어져 있으면(단락) 아니다', () => {
      // 다리 오른쪽에 G2를 하나 더 두고, 그 양 끝을 도선으로 돌려 잇는다.
      const base = bridge();
      const b = new BoardBuilder(8, 5);
      for (const p of base.parts) b.part(p);
      b.part({ id: 'G2', kind: 'galvanometer', x: 6, y: 2, orient: 'h' })
        .path(...ring(0, 0, 4, 4))
        .path([2, 0], [2, 1], [2, 2], [2, 3], [2, 4])
        .path([2, 2], [3, 2], [4, 2])
        .path([5, 2], [6, 2], [7, 2])
        .path([5, 2], [5, 1], [6, 1], [7, 1], [7, 2]);
      const c = solved(b.build());
      const [a2, b2] = c.netlist.terminals.get('G2')!;
      expect(a2).toBe(b2);
      expect(findWheatstone(c).map((m) => m.galvanometer)).toEqual(['G']);
    });
  });
});

describe('WheatstoneTracker (1초 유지)', () => {
  it('평형이 1초 이어진 순간 한 번만 알린다', () => {
    const c = new Circuit(bridge());
    const t = new WheatstoneTracker();
    let fired = 0;
    let at = 0;
    for (let i = 0; i < 3000; i++) {
      c.step();
      const ev = t.update(c, 1e-3);
      if (ev.length) {
        fired += ev.length;
        at = c.time;
      }
    }
    expect(fired).toBe(1);
    expect(at).toBeCloseTo(1, 6);
  });

  it('평형이 깨지면 처음부터 다시 센다', () => {
    const c = new Circuit(bridge());
    const t = new WheatstoneTracker();
    c.run(0); // 아무것도 안 함
    for (let i = 0; i < 800; i++) {
      c.step();
      expect(t.update(c, 1e-3)).toEqual([]);
    }
    c.setBoard(bridge({ ohms: [10, 20, 30, 50] }));
    c.step();
    t.update(c, 1e-3);
    expect(t.heldTime('G')).toBe(0);
    c.setBoard(bridge());
    let fired = 0;
    for (let i = 0; i < 999; i++) {
      c.step();
      fired += t.update(c, 1e-3).length;
    }
    expect(fired).toBe(0);
    c.step();
    expect(t.update(c, 1e-3)).toHaveLength(1);
  });
});
