import { describe, expect, it } from 'vitest';
import { parseArcade, parseProgress, isOpen, sortStages } from '../src/app/progress';
import { parseStage } from '../src/game';
import { exampleBoard } from '../src/play/examples';
import { Lab } from '../src/play/lab';
import { stageText } from '../src/i18n/stages';
import { Bulb } from '../src/sim';

const files = import.meta.glob<unknown>('../content/stages/*.json', {
  import: 'default',
  eager: true,
});
const ids = Object.keys(files).map((p) => p.slice(p.lastIndexOf('/') + 1, -5));
const lab = (id: string) =>
  new Lab(exampleBoard(parseStage(files[`../content/stages/${id}.json`])));

describe('해설 회로', () => {
  it.each(ids)('%s: 예시 회로에 전류가 흐르고 문구가 있다', (id) => {
    if (id !== '2-6') expect(lab(id).supply).toBeGreaterThan(0.05);
    expect(stageText[id]!.steps).toHaveLength(3);
  });

  it('문구의 숫자가 예시 회로의 계산값과 같다', () => {
    const supply = (id: string) => lab(id).supply.toFixed(2);
    expect(supply('1-1')).toBe('0.50');
    expect(supply('1-2')).toBe('0.50');
    expect(supply('1-3')).toBe('0.25');
    expect(supply('1-4')).toBe('1.00');
    expect(supply('1-5')).toBe('0.50');
    expect(supply('1-6')).toBe('0.50');
    expect(supply('1-10')).toBe('0.75');
    expect(supply('2-1')).toBe('0.75');
    expect(supply('2-2')).toBe('0.08');
    expect(lab('1-7').total).toBeCloseTo(30, 2);
    expect(lab('1-8').total).toBeCloseTo(5, 2);
    expect(lab('1-9').total).toBeCloseTo(15, 2);
    const bright = lab('1-10')
      .circuit.elements.flatMap((e) => (e instanceof Bulb ? [Math.round(e.brightness * 100)] : []))
      .sort((a, b) => b - a);
    expect(bright).toEqual([100, 25, 25]);
  });

  it('챕터 2: 다리 양 끝의 전위, 검류계 전류, 충전 곡선', () => {
    const three = lab('2-3');
    expect(three.circuit.get('G')!.current * -1000).toBeCloseTo(66.7, 0);
    three.unbridge();
    three.advance(0.01);
    expect(three.potential(4, 2, 'L')).toBeCloseTo(4, 1);
    expect(three.potential(4, 2, 'R')).toBeCloseTo(5, 1);
    const four = lab('2-4');
    expect(four.potential(4, 2, 'L')).toBeCloseTo(4, 1);
    expect(four.potential(4, 2, 'R')).toBeCloseTo(4, 1);
    for (const id of ['G1', 'G2']) {
      expect(Math.abs(lab('2-7').circuit.get(id)!.current)).toBeLessThan(1e-4);
    }
    const curve = lab('2-6').chargeCurve('C', 3);
    expect(curve[200]).toBeCloseTo(3.8, 1);
    expect(lab('2-6').signature()).toBe('20000');
  });

  it('단자 판은 A에서 B로 흐른다', () => {
    const f = lab('1-7').wireFlow().cells;
    expect(f.get('0,2')!.R!).toBeCloseTo(0.2, 2);
    expect(f.get('6,2')!.L!).toBeCloseTo(-0.2, 2);
  });

  it('끊으면 전류가 0, 되돌리면 다시 흐른다', () => {
    const l = lab('1-1');
    l.cut();
    l.advance(0.01);
    expect(l.supply).toBeLessThan(1e-6);
    l.reset();
    l.advance(0.01);
    expect(l.supply).toBeCloseTo(0.5, 2);
  });

  it('같은 회로인지는 소자와 전류로 가린다', () => {
    expect(lab('1-7').signature()).toBe('resistor10:0.20,resistor20:0.20');
    expect(lab('1-2').signature()).toContain('switch');
  });
});

describe('진행 기록', () => {
  it('10번은 9번 다음, 보스는 챕터의 끝', () => {
    expect(sortStages(['2-1', '1-B', '1-10', '1-2', '1-9'])).toEqual(
      ['1-2', '1-9', '1-10', '1-B', '2-1'],
    ); // prettier-ignore
  });
  it('예전 1-B 기록은 1-10으로 옮기고, 새 기록은 그대로 둔다', () => {
    const b = { stars: 3, score: 10 };
    expect([...parseProgress({ '1-B': b }).keys()]).toEqual(['1-10']);
    expect([...parseProgress({ v: 2, '1-B': b }).keys()]).toEqual(['1-B']);
  });

  it('아케이드 최고 기록은 점수와 레벨이 맞을 때만 읽는다', () => {
    expect(parseArcade({ score: 1200, level: 3 })).toEqual({ score: 1200, level: 3 });
    for (const bad of [null, 5, {}, { score: 0, level: 1 }, { score: 'x', level: 2 }]) {
      expect(parseArcade(bad)).toBeNull();
    }
  });

  it('앞 스테이지를 깨야 다음이 열린다', () => {
    const order = ['1-1', '1-2', '1-3'];
    const best = parseProgress({ '1-1': { stars: 2, score: 10 }, x: 3, y: { stars: 9, score: 1 } });
    expect([...best.keys()]).toEqual(['1-1']);
    expect(order.map((id) => isOpen(order, id, best))).toEqual([true, true, false]);
  });
});
