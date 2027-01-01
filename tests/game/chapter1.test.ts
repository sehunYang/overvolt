import { describe, expect, it } from 'vitest';
import { parseStage, type StageDef } from '../../src/game';
import { EXAMPLES } from '../../src/play/examples';
import { solve, type Solution } from './solve';

const files = import.meta.glob<unknown>('../../content/stages/1-*.json', {
  import: 'default',
  eager: true,
});
const load = (id: string): StageDef => parseStage(files[`../../content/stages/${id}.json`]);

const SOLUTIONS: Record<string, Solution> = {
  ...EXAMPLES,
  '1-2': { ...EXAMPLES['1-2']!, toggles: 3 },
};
const RING = (right: number) => EXAMPLES[right === 5 ? '1-1' : '1-6']!.wires[0]!;

const ids = Object.keys(SOLUTIONS).filter((id) => id.startsWith('1'));

describe('챕터 1 스테이지', () => {
  it('열 개가 모두 있고 형식이 맞다', () => {
    expect(Object.keys(files)).toHaveLength(10);
    for (const id of ids) expect(load(id).id).toBe(id);
  });

  it.each(ids)('%s: 모범 풀이로 별 셋', (id) => {
    const stage = load(id);
    const s = solve(stage, SOLUTIONS[id]!);
    expect(s.rules!.status).toBe('cleared');
    expect(s.rules!.result!.stars).toBe(3);
    expect(s.rules!.result!.score.parts).toBe(200);
    const wires = s.board.wireCellCount - s.board.terminals.size;
    expect(wires).toBeLessThanOrEqual(stage.par.wires);
    expect(stage.ink.max).toBeGreaterThanOrEqual(stage.par.wires * 1.5);
  });

  it.each(ids)('%s: 벨트가 밀려서 터지는 일은 없고, 첫 폭발까지 25초가 넘는다', (id) => {
    const { conveyor } = load(id);
    expect(conveyor.fuse).toBeLessThanOrEqual(conveyor.interval * 5);
    expect(conveyor.fuse).toBeGreaterThan(25);
  });

  it('1-2: 스위치 없이 켜거나, 켜기만 하고 끄지 않으면 클리어가 아니다', () => {
    const bare = solve(load('1-2'), { parts: [], wires: [RING(5)] });
    expect(bare.rules!.status).toBe('playing');
    const once = solve(load('1-2'), { ...SOLUTIONS['1-2']!, toggles: 1 });
    expect(once.rules!.status).toBe('playing');
  });

  it('1-2: 켜기, 끄기, 다시 켜기를 차례로 센다', () => {
    const done = [0, 1, 2, 3].map((toggles) => {
      const s = solve(load('1-2'), { ...SOLUTIONS['1-2']!, toggles });
      return s.rules!.objectives[0]!.value;
    });
    expect(done).toEqual([0, 1, 2, 3]);
  });

  it('1-3: 전구를 나란히 연결하면, 1-4: 한 줄로 연결하면 클리어가 아니다', () => {
    const wide = solve(load('1-3'), {
      parts: [['bulb', [4, 2], 'v']],
      wires: [
        RING(5),
        [
          [4, 1],
          [4, 3],
        ],
      ],
    });
    expect(wide.rules!.status).toBe('playing');
    const row = solve(load('1-4'), {
      parts: [['bulb', [1, 1]]],
      wires: [
        [
          [0, 2],
          [0, 1],
          [3, 1],
          [3, 3],
          [0, 3],
          [0, 2],
        ],
      ],
    });
    expect(row.rules!.status).toBe('playing');
  });

  it('1-6: 저항 없이 전구만 연결하면 끊어지고, 치우고 다시 할 수 있다', () => {
    const s = solve(load('1-6'), {
      parts: [['bulb', [2, 2], 'v']],
      wires: SOLUTIONS['1-6']!.wires,
    });
    expect(s.rules!.gauge).toBeCloseTo(0.25);
    s.input({ type: 'remove', id: 'C1' });
    s.run(2);
    expect(s.board.part('C1')).toBeUndefined();
    expect(s.rules!.discards).toBe(0);
  });
});
