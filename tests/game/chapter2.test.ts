import { describe, expect, it } from 'vitest';
import { parseStage, type StageDef } from '../../src/game';
import { EXAMPLES } from '../../src/play/examples';
import { solve, type Solution } from './solve';

const files = import.meta.glob<unknown>('../../content/stages/2-*.json', {
  import: 'default',
  eager: true,
});
const load = (id: string): StageDef => parseStage(files[`../../content/stages/${id}.json`]);
const ids = ['2-1', '2-2', '2-3', '2-4', '2-5', '2-6', '2-7'];
const solution = (id: string): Solution => ({
  ...EXAMPLES[id]!,
  ...(id === '2-6' ? { toggles: 1 } : {}),
});

/** 모범 풀이를 하고, 답이나 충전이 필요하면 거기까지 한다 */
function play(id: string, sol = solution(id)) {
  const s = solve(load(id), sol);
  if (id === '2-5') s.input({ type: 'answer', objective: 1, choice: 1 });
  s.run(id === '2-6' ? 120 : 100);
  return s;
}

describe('챕터 2 스테이지', () => {
  it('일곱 개가 모두 있고 형식이 맞다', () => {
    expect(Object.keys(files)).toHaveLength(7);
    for (const id of ids) expect(load(id).id).toBe(id);
  });

  it.each(ids)('%s: 모범 풀이로 별 셋', (id) => {
    const stage = load(id);
    const s = play(id);
    expect(s.rules!.status).toBe('cleared');
    expect(s.rules!.result!.stars).toBe(3);
    expect(s.rules!.result!.score.parts).toBe(200);
    expect(s.board.wireCellCount).toBeLessThanOrEqual(stage.par.wires);
    expect(stage.ink.max).toBeGreaterThanOrEqual(stage.par.wires * 1.5);
  });

  it.each(ids)('%s: 벨트가 밀려서 터지는 일은 없고, 첫 폭발까지 20초가 넘는다', (id) => {
    const { conveyor } = load(id);
    expect(conveyor.fuse).toBeLessThanOrEqual(conveyor.interval * 5);
    expect(conveyor.fuse).toBeGreaterThan(20);
  });

  it('2-3: 다리를 놓지 않으면 클리어가 아니다', () => {
    const [one, two] = EXAMPLES['2-3']!.parts;
    const s = play('2-3', { ...solution('2-3'), parts: [one!, two!] });
    expect(s.rules!.status).toBe('playing');
  });

  it('2-3: 다리를 놓아도 저항의 비가 다르면 클리어가 아니다', () => {
    const [a, b, c, d] = EXAMPLES['2-3']!.parts;
    const swapped = [
      a!,
      b!,
      [60, c![1], c![2]],
      [30, d![1], d![2]],
    ] as (typeof EXAMPLES)[string]['parts'];
    const s = play('2-3', { ...solution('2-3'), parts: swapped });
    expect(s.rules!.objectives[0]!.value).toBeGreaterThan(0.01);
    expect(s.rules!.status).toBe('playing');
  });

  it('2-4: 가변저항이 한 칸만 어긋나도 평형이 아니다', () => {
    for (const r of [35, 45]) {
      const s = play('2-4', { ...solution('2-4'), rheostats: { R4: r } });
      expect(s.rules!.status).toBe('playing');
    }
  });

  it('2-5: 평형 전에는 답할 수 없고, 틀리면 게이지가 오른다', () => {
    const off = solve(load('2-5'), { ...solution('2-5'), rheostats: { R3: 30 } });
    off.input({ type: 'answer', objective: 1, choice: 1 });
    off.run(1);
    expect(
      off.drainEvents().some((e) => e.type === 'rejected' && e.reason === 'not_balanced'),
    ).toBe(true);
    const on = solve(load('2-5'), solution('2-5'));
    on.input({ type: 'answer', objective: 1, choice: 0 });
    on.run(100);
    expect(on.rules!.gauge).toBeCloseTo(0.25);
    expect(on.rules!.status).toBe('playing');
    on.input({ type: 'answer', objective: 1, choice: 1 });
    on.run(100);
    expect(on.rules!.status).toBe('cleared');
  });

  it('2-6: 저항이 틀리면 띠를 벗어나고, 방전한 뒤 고쳐서 다시 잴 수 있다', () => {
    const s = play('2-6', { ...solution('2-6'), parts: [[10000, [3, 1]]] });
    const sweep = () => s.rules!.sweeps.get(0)!;
    expect(sweep().sample).toBeCloseTo(6 * (1 - Math.exp(-2)), 1);
    expect(s.rules!.status).toBe('playing');
    s.input({ type: 'toggle', id: 'S' });
    s.input({ type: 'discharge', id: 'C' });
    s.input({ type: 'remove', id: 'C1' });
    s.run(1);
    expect(sweep()).toMatchObject({ time: 0, sample: null });
    for (let i = 0; i < 3600; i++) {
      const item = s.rules!.conveyor.belt.find((b) => b.def.R === 20000);
      if (item) {
        s.input({ type: 'pick', item: item.id });
        break;
      }
      s.advance();
    }
    s.input({ type: 'put', cell: [3, 1] });
    s.input({ type: 'toggle', id: 'S' });
    s.run(240);
    expect(s.rules!.sweeps.get(0)!.sample).toBeCloseTo(6 * (1 - Math.exp(-1)), 1);
    expect(s.rules!.status).toBe('cleared');
  });

  it('2-6: 스위치를 닫은 채 방전해도 처음부터 다시 잰다', () => {
    const s = solve(load('2-6'), solution('2-6'));
    s.input({ type: 'discharge', id: 'C' });
    s.run(1);
    expect(s.rules!.sweeps.get(0)!.time).toBe(0);
    s.run(230);
    expect(s.rules!.sweeps.get(0)!.sample).toBeCloseTo(6 * (1 - Math.exp(-1)), 1);
    expect(s.rules!.status).toBe('cleared');
  });

  it('축전기가 아니면 방전할 수 없다', () => {
    const s = solve(load('2-6'), solution('2-6'));
    s.input({ type: 'discharge', id: 'S' });
    s.run(1);
    expect(s.drainEvents()).toContainEqual(
      expect.objectContaining({ type: 'rejected', reason: 'wrong_kind' }),
    );
  });
});
