import type { BossDef } from '../game';
import { ko } from '../i18n/ko';
import { button, el } from './dom';
import { dimBackdrop } from './menu';
import { keyNav } from './nav';
import { pixelText } from './pixelText';

/** 보스 시작 전 안내 */
export function bossCard(
  id: string,
  def: BossDef,
  on: { start: () => void; back: () => void },
): HTMLElement {
  const t = ko.boss;
  const start = button(ko.play.start, on.start, true);
  const root = el(
    'div',
    { class: 'page' },
    dimBackdrop(),
    el(
      'section',
      { class: 'panel lobby' },
      pixelText('lobby-title', t.name(id), { size: 76, dot: 2, tone: 'hot', gap: 0.06 }),
      el('p', { class: 'lobby-best', text: t.lead(def.steps.length) }),
      el('ul', { class: 'concept-how' }, ...t.rules.map((text) => el('li', { text }))),
      el('div', { class: 'concept-buttons' }, button(ko.back, on.back), start),
    ),
  );
  keyNav(root, on.back);
  queueMicrotask(() => start.focus());
  return root;
}
