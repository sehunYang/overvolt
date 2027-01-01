import { describe, expect, it } from 'vitest';
import { clock, niceRange, objectiveText, partLabel, partRating } from '../../src/ui/format';
import { boardRect } from '../../src/render/layout';

describe('화면 글자', () => {
  it('소자 값 표시표', () => {
    expect(partLabel({ type: 'resistor', R: 12, P: 5 })).toBe('12Ω');
    expect(partLabel({ type: 'resistor', R: 20000 })).toBe('20kΩ');
    expect(partLabel({ type: 'bulb', R: 12, P: 3 })).toBe('12Ω');
    expect(partRating({ type: 'bulb', R: 12, P: 3 })).toBe('6V 3W'); // 정격 전압 √(PR)
    expect(partRating({ type: 'resistor', R: 12, P: 5 })).toBe('');
    expect(partLabel({ type: 'capacitor', C: 1e-4, Vmax: 10 })).toBe('100μF');
    expect(partLabel({ type: 'unknown', R: 50 })).toBe('?'); // 값을 알려 주지 않는다
  });

  it('목표 문구는 범위의 가운데 값을 쓴다', () => {
    expect(objectiveText({ kind: 'current', target: 'A1', min: 0.48, max: 0.52 })).toBe(
      '전류 0.50 A',
    );
    expect(objectiveText({ kind: 'lit', target: 'B1', min: 0.8, max: 1.2 })).toBe(
      '전구 밝기 80~120%',
    );
    expect(objectiveText({ kind: 'lit', target: 'A', min: 0.9, max: 1.1 })).toBe(
      '전구 A 밝기 90~110%',
    );
    expect(objectiveText({ kind: 'lit', count: 2, min: 0.2, max: 0.3 })).toBe(
      '전구 2개 밝기 20~30%',
    );
  });

  it('계기 눈금은 목표 값이 가운데쯤 오는 읽기 쉬운 값', () => {
    expect(niceRange(0.52)).toBe(1);
    expect(niceRange(4.1)).toBe(10);
    expect(niceRange(0.08)).toBeCloseTo(0.2);
  });

  it('남은 시간', () => {
    expect(clock(35)).toBe('0:35');
    expect(clock(61.2)).toBe('1:02');
    expect(clock(-3)).toBe('0:00');
  });
});

describe('판 자리', () => {
  it('8×5칸은 시안 자리 그대로, 작은 판은 가운데', () => {
    expect(boardRect(8, 5)).toEqual({ x: 240, y: 114, w: 768, h: 480 });
    expect(boardRect(7, 5).x).toBe(288);
  });
});
