import { describe, expect, it } from 'vitest';
import { Circuit, WireFlow, cellThroughput, type PartSpec } from '../../src/sim';
import { BoardBuilder, relErr, ring } from './board';

const E: PartSpec = { id: 'E', kind: 'battery', emf: 6, r: 0.1, x: 0, y: 1, orient: 'v' };
const R = (id: string, ohms: number, x: number, y: number): PartSpec => ({
  id,
  kind: 'resistor',
  ohms,
  ratedPower: 1000,
  x,
  y,
  orient: 'v',
});

describe('도선 구간별 전류', () => {
  it('직렬 고리: 모든 도선 칸에 같은 전류, 방향은 +극 → 저항', () => {
    const board = new BoardBuilder(3, 3)
      .part(E)
      .part(R('R', 12, 2, 1))
      .path(...ring(0, 0, 2, 2))
      .build();
    const c = new Circuit(board);
    c.step();
    const flow = new WireFlow(board).compute(c);
    const I = 6 / 12.1;
    for (const key of ['0,0', '1,0', '2,0', '2,2', '1,2', '0,2']) {
      expect(relErr(cellThroughput(flow.cells.get(key)!), I)).toBeLessThan(1e-6);
    }
    // 위 줄 가운데 칸: 왼쪽에서 들어와(-I) 오른쪽으로 나간다(+I)
    const top = flow.cells.get('1,0')!;
    expect(top.R!).toBeCloseTo(I, 6);
    expect(top.L!).toBeCloseTo(-I, 6);
  });

  it('병렬: 접합점에서 가지 전류로 갈라진다', () => {
    const board = new BoardBuilder(4, 3)
      .part(E)
      .part(R('R1', 10, 3, 1))
      .part(R('R2', 30, 2, 1))
      .path(...ring(0, 0, 3, 2))
      .path([2, 0], [2, 1], [2, 2])
      .build();
    const c = new Circuit(board);
    c.step();
    const flow = new WireFlow(board).compute(c);
    const i1 = c.get('R1')!.current;
    const i2 = c.get('R2')!.current;
    const junction = flow.cells.get('2,0')!;
    expect(junction.R!).toBeCloseTo(i1, 6); // R1 쪽으로
    expect(junction.B!).toBeCloseTo(i2, 6); // R2 쪽으로
    expect(relErr(cellThroughput(flow.cells.get('3,0')!), i1)).toBeLessThan(1e-6);
    expect(relErr(cellThroughput(flow.cells.get('1,0')!), i1 + i2)).toBeLessThan(1e-6);
  });

  it('매달린 도선과 닫힌 스위치', () => {
    const board = new BoardBuilder(4, 3)
      .part(E)
      .part({ id: 'S', kind: 'switch', closed: true, x: 1, y: 0, orient: 'h' })
      .part(R('R', 12, 2, 1))
      .path(...ring(0, 0, 2, 2))
      .path([2, 0], [3, 0]) // 끝이 막힌 도선
      .build();
    const c = new Circuit(board);
    c.step();
    const flow = new WireFlow(board).compute(c);
    expect(cellThroughput(flow.cells.get('3,0')!)).toBeCloseTo(0, 9);
    expect(relErr(flow.switches.get('S')!, 6 / 12.1)).toBeLessThan(1e-6);
  });
});
