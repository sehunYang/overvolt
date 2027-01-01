import { settings } from '../app/settings';
import type { PartDef } from '../game';
import type { PartSpec } from '../sim';
import { bulbName, partLabel, partRating } from './format';

export interface Label {
  text: string;
  /** 아래에 작고 흐리게 적는 정격 */
  sub: string;
  x: number;
  y: number;
}

/** 벨트·손의 소자 값. 색 띠 모드에서는 저항값 숫자를 숨긴다(색 띠로 읽기). */
const valueOf = (def: PartDef): string =>
  settings.bands && def.type === 'resistor' ? '' : partLabel(def);

export type LooseLabel = Pick<Label, 'text' | 'sub'>;

/** 벨트·손의 소자 이름표 */
export const looseLabel = (def: PartDef): LooseLabel => ({
  text: valueOf(def),
  sub: partRating(def),
});

/** 판에 놓인 소자의 값 표시표 자리. c = 칸 가운데(도트) */
export function boardLabel(spec: PartSpec, def: PartDef, c: { x: number; y: number }): Label {
  const letter = spec.kind === 'bulb' ? bulbName(spec.id) : '';
  const value = valueOf(def);
  const sub = partRating(def);
  const text = letter ? `${letter} · ${value}` : value;
  if (spec.orient === 'h') return { text, sub, x: c.x, y: c.y + 38 };
  // 세로 소자는 옆에 단다. 유리가 오른쪽인 전구와, 오른쪽에 충전 표시판이 있는 축전기는 왼쪽
  return {
    text,
    sub,
    x: c.x + (spec.kind === 'bulb' || spec.kind === 'capacitor' ? -36 : 36),
    y: c.y,
  };
}
