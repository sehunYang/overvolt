import { settings } from '../app/settings';
import type { PartDef } from '../game';
import type { PartSpec } from '../sim';
import { bulbName, partLabel } from './format';

export interface Label {
  text: string;
  x: number;
  y: number;
}

/** 벨트·손의 소자 값. 색 띠 모드에서는 저항값 숫자를 숨긴다(색 띠로 읽기). */
export const valueOf = (def: PartDef): string =>
  settings.bands && def.type === 'resistor' ? '' : partLabel(def);

/** 판에 놓인 소자의 값 표시표 자리. c = 칸 가운데(도트) */
export function boardLabel(spec: PartSpec, def: PartDef, c: { x: number; y: number }): Label {
  const letter = spec.kind === 'bulb' ? bulbName(spec.id) : '';
  const value = valueOf(def);
  const text = letter ? `${letter} · ${value}` : value;
  if (spec.orient === 'h') return { text, x: c.x, y: c.y + 38 };
  // 세로 소자는 옆에 단다. 유리가 오른쪽인 전구와, 오른쪽에 충전 표시판이 있는 축전기는 왼쪽
  return { text, x: c.x + (spec.kind === 'bulb' || spec.kind === 'capacitor' ? -36 : 36), y: c.y };
}
