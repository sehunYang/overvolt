import type { BoardSpec, PartSpec, WireCell } from '../../src/sim';

/**
 * 성능 측정용 격자 회로: 짝수 칸(x, y 모두 짝수)은 4방향 접합점, 그 사이는 저항.
 * 접합점 하나 = 노드 하나 → 노드 수 = ⌈W/2⌉ × ⌈H/2⌉.
 */
export function resistorMesh(cols: number, rows: number): BoardSpec {
  const W = cols * 2 - 1;
  const H = rows * 2 - 1;
  const wires: WireCell[] = [];
  const parts: PartSpec[] = [];
  let k = 0;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const ex = x % 2 === 0;
      const ey = y % 2 === 0;
      if (ex && ey) wires.push({ x, y, sides: ['L', 'R', 'T', 'B'] });
      else if (ex !== ey) {
        const orient = ey ? 'h' : 'v';
        if (k === 0) parts.push({ id: 'E', kind: 'battery', emf: 12, r: 0.1, x, y, orient });
        else
          parts.push({
            id: `R${k}`,
            kind: 'resistor',
            ohms: 1 + (k % 7),
            ratedPower: 1e6,
            x,
            y,
            orient,
          });
        k++;
      }
    }
  }
  return { width: W, height: H, wires, parts };
}
