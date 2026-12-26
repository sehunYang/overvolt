import { describe, expect, it } from 'vitest';
import { Circuit } from '../../src/sim';
import { resistorMesh } from './mesh';

/**
 * 성능 측정 (M1 12/25): 노드 150개 회로. 크롬북 실측은 M2.
 * 시간을 재므로 다른 검사와 함께 돌리지 않는다(`npm test`가 마지막에 따로 돌린다).
 */
describe('성능: 노드 150개', () => {
  const board = resistorMesh(15, 10);

  function measure(fn: () => void, reps: number): number {
    for (let i = 0; i < 5; i++) fn(); // 예열
    const t0 = performance.now();
    for (let i = 0; i < reps; i++) fn();
    return (performance.now() - t0) / reps;
  }

  it('보드가 바뀐 스텝(넷리스트 + 행렬 + LU) / 평소 스텝(우변 + 대입)', () => {
    const rebuild = measure(() => new Circuit(board).step(), 30);
    const c = new Circuit(board);
    c.step();
    const step = measure(() => c.step(), 2000);
    console.log(
      `[perf] 노드 ${c.netlist.nodeCount}: 보드 변경 스텝 ${rebuild.toFixed(3)} ms, 평소 스텝 ${(step * 1000).toFixed(1)} µs`,
    );
    // 평소 스텝은 프레임당 16회(1 ms × 16) 돌아도 1 ms 미만이어야 한다.
    expect(step * 16).toBeLessThan(1);
    // 보드 변경은 드물다(배치·도선 변경 때). 넉넉한 상한만 둔다.
    expect(rebuild).toBeLessThan(20);
  });
});
