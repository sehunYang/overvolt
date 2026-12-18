import { describe, expect, it } from 'vitest';
import { buildNetlist, NetlistError, portCount, sidePort, type BoardSpec } from '../../src/sim';

const empty = (w: number, h: number): BoardSpec => ({ width: w, height: h, wires: [], parts: [] });

describe('접점 번호', () => {
  it('이웃한 두 셀이 공유하는 변은 같은 접점이다', () => {
    expect(sidePort(3, 2, 0, 0, 'R')).toBe(sidePort(3, 2, 1, 0, 'L'));
    expect(sidePort(3, 2, 2, 0, 'B')).toBe(sidePort(3, 2, 2, 1, 'T'));
  });

  it('모든 변이 서로 다른 번호를 가진다', () => {
    const W = 4;
    const H = 3;
    const seen = new Set<number>();
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++)
        for (const s of ['L', 'R', 'T', 'B'] as const) seen.add(sidePort(W, H, x, y, s));
    expect(seen.size).toBe(portCount(W, H));
    expect(Math.max(...seen)).toBe(portCount(W, H) - 1);
  });
});

describe('연결성 (Union-Find)', () => {
  it('한 셀 안의 도선은 모두 접합점으로 이어진다', () => {
    const net = buildNetlist({ ...empty(3, 3), wires: [{ x: 1, y: 1, sides: ['L', 'R', 'T'] }] });
    const p = (s: 'L' | 'R' | 'T' | 'B') => net.portNode[sidePort(3, 3, 1, 1, s)];
    expect(p('L')).toBe(p('R'));
    expect(p('L')).toBe(p('T'));
    expect(p('B')).toBe(-1);
    expect(net.nodeCount).toBe(1);
  });

  it('공유 변을 통해 이웃 셀의 도선이 이어진다', () => {
    const net = buildNetlist({
      ...empty(3, 1),
      wires: [
        { x: 0, y: 0, sides: ['L', 'R'] },
        { x: 1, y: 0, sides: ['L', 'R'] },
      ],
    });
    expect(net.portNode[sidePort(3, 1, 0, 0, 'L')]).toBe(net.portNode[sidePort(3, 1, 1, 0, 'R')]);
    expect(net.nodeCount).toBe(1);
  });

  it('닿지 않은 도선은 서로 다른 노드다', () => {
    const net = buildNetlist({
      ...empty(3, 1),
      wires: [
        { x: 0, y: 0, sides: ['L', 'T'] },
        { x: 2, y: 0, sides: ['R', 'B'] },
      ],
    });
    expect(net.nodeCount).toBe(2);
  });

  it('같은 셀이라도 도선이 지나지 않은 변은 연결되지 않는다(소자 칸 경계)', () => {
    // (0,0) 도선이 오른쪽 변까지, (1,0) 도선은 오른쪽 변에서 시작 → 가운데 변을 공유하지 않음
    const net = buildNetlist({
      ...empty(3, 1),
      wires: [
        { x: 0, y: 0, sides: ['L', 'R'] },
        { x: 2, y: 0, sides: ['L', 'R'] },
      ],
    });
    expect(net.nodeCount).toBe(2);
  });

  it('열린 스위치는 두 단자를 끊고, 닫힌 스위치는 잇는다', () => {
    const board = (closed: boolean): BoardSpec => ({
      ...empty(3, 1),
      wires: [
        { x: 0, y: 0, sides: ['R'] },
        { x: 2, y: 0, sides: ['L'] },
      ],
      parts: [{ id: 'S', kind: 'switch', x: 1, y: 0, orient: 'h', closed }],
    });
    const open = buildNetlist(board(false));
    const [a, b] = open.terminals.get('S')!;
    expect(a).not.toBe(b);
    expect(open.nodeCount).toBe(2);
    const shut = buildNetlist(board(true));
    const [c, d] = shut.terminals.get('S')!;
    expect(c).toBe(d);
    expect(shut.nodeCount).toBe(1);
  });

  it('소자 단자: h는 왼쪽(a)·오른쪽(b), v는 위(a)·아래(b), reversed는 뒤집는다', () => {
    const W = 2;
    const H = 2;
    const net = buildNetlist({
      ...empty(W, H),
      parts: [
        { id: 'R1', kind: 'resistor', ohms: 10, x: 0, y: 0, orient: 'h' },
        { id: 'R2', kind: 'resistor', ohms: 10, x: 1, y: 1, orient: 'v', reversed: true },
      ],
    });
    const node = (x: number, y: number, s: 'L' | 'R' | 'T' | 'B') =>
      net.portNode[sidePort(W, H, x, y, s)];
    expect(net.terminals.get('R1')).toEqual([node(0, 0, 'L'), node(0, 0, 'R')]);
    expect(net.terminals.get('R2')).toEqual([node(1, 1, 'B'), node(1, 1, 'T')]);
  });

  it('노드 번호는 입력 순서와 무관하게 결정적이다', () => {
    const wires = [
      { x: 0, y: 0, sides: ['R'] as const },
      { x: 2, y: 0, sides: ['L'] as const },
    ];
    const a = buildNetlist({ ...empty(3, 1), wires });
    const b = buildNetlist({ ...empty(3, 1), wires: [...wires].reverse() });
    expect([...a.portNode]).toEqual([...b.portNode]);
  });
});

describe('입력 검증', () => {
  it('보드 밖 위치', () => {
    expect(() => buildNetlist({ ...empty(2, 2), wires: [{ x: 2, y: 0, sides: ['L'] }] })).toThrow(
      NetlistError,
    );
  });

  it('한 칸에 둘이 겹침', () => {
    expect(() =>
      buildNetlist({
        ...empty(2, 2),
        wires: [{ x: 0, y: 0, sides: ['L'] }],
        parts: [{ id: 'R', kind: 'resistor', ohms: 1, x: 0, y: 0, orient: 'h' }],
      }),
    ).toThrow(/겹쳐/);
  });

  it('id 중복', () => {
    expect(() =>
      buildNetlist({
        ...empty(2, 2),
        parts: [
          { id: 'R', kind: 'resistor', ohms: 1, x: 0, y: 0, orient: 'h' },
          { id: 'R', kind: 'resistor', ohms: 1, x: 1, y: 0, orient: 'h' },
        ],
      }),
    ).toThrow(/중복/);
  });
});
