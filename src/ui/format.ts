import type { ObjectiveDef, PartDef } from '../game';
import { ko } from '../i18n/ko';

const trim = (v: number, digits: number) => String(Number(v.toFixed(digits)));

export const ohms = (r: number) => (r >= 1000 ? `${trim(r / 1000, 1)}kΩ` : `${trim(r, 1)}Ω`);

/** 소자 앞 값 표시표 */
export function partLabel(d: PartDef): string {
  switch (d.type) {
    case 'battery':
      return `${trim(d.V ?? 0, 1)}V`;
    case 'resistor':
    case 'bulb':
      return ohms(d.R ?? 0);
    case 'rheostat':
      return `0~${ohms(d.Rmax ?? 100)}`;
    case 'capacitor':
      return `${trim((d.C ?? 0) * 1e6, 0)}μF`;
    case 'ammeter':
      return 'A';
    case 'voltmeter':
      return 'V';
    case 'galvanometer':
      return 'G';
    case 'unknown':
      return '?';
    default:
      return '';
  }
}

/** 값 아래에 작게 적는 것: 전구의 정격 전압과 정격 전력 */
export const partRating = (d: PartDef): string =>
  d.type === 'bulb' ? `${trim(Math.sqrt((d.R ?? 0) * (d.P ?? 0)), 1)}V ${trim(d.P ?? 0, 1)}W` : '';

/** 이름표를 달 전구인가: id가 대문자 한 글자(A, B…)일 때만 이름을 보인다. */
export const bulbName = (id: string) => (/^[A-Z]$/.test(id) ? id : '');

/** named: 같은 종류의 목표가 여럿이라 계기 이름을 붙인다 */
export function objectiveText(o: ObjectiveDef, named = false): string {
  const g = ko.goal;
  switch (o.kind) {
    case 'lit':
      if ('count' in o) return g.lit(o.count > 1 ? `${o.count}개` : '', o.min, o.max);
      return g.lit(bulbName(o.target), o.min, o.max);
    case 'current': {
      const text = g.current(`${((o.min + o.max) / 2).toFixed(2)} A`);
      return named ? g.named(o.target, text) : text;
    }
    case 'galvanometer_zero':
      return named ? g.named(o.target, g.needle) : g.galvanometer_zero;
    case 'waveform':
      return g.waveform(o.t, `${((o.min + o.max) / 2).toFixed(1)} V`);
    case 'voltage':
      return g.voltage(`${((o.min + o.max) / 2).toFixed(1)} V`);
    case 'resistance':
      return g.resistance(o.a, o.b, `${trim((o.min + o.max) / 2, 1)} Ω`);
    default:
      return g[o.kind];
  }
}

/** 두 단자 사이의 지금 합성저항. 이어지지 않았으면 끊김 */
export const ohmsNow = (v: number | null) =>
  v === null || !Number.isFinite(v) || v > 1e6 ? ko.goal.open : ko.goal.now(`${trim(v, 1)} Ω`);

const GOAL_ICON: Record<ObjectiveDef['kind'], string> = {
  lit: 'lit',
  switch: 'lit',
  current: 'current',
  voltage: 'voltage',
  resistance: 'resistance',
  bridge: 'galvo',
  galvanometer_zero: 'galvo',
  answer: 'answer',
  waveform: 'waveform',
};
export const objectiveIcon = (o: ObjectiveDef) => GOAL_ICON[o.kind];

/** 계기 눈금 끝 값: 목표의 두 배쯤 되는 읽기 쉬운 값 */
export function niceRange(target: number): number {
  const want = target * 1.6;
  const unit = 10 ** Math.floor(Math.log10(want));
  for (const k of [1, 2, 5, 10]) if (k * unit >= want - 1e-9) return k * unit;
  return 10 * unit;
}

export const clock = (s: number) => {
  const t = Math.max(0, Math.ceil(s));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};
