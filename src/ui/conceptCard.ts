import { phone } from '../app/device';
import { settings } from '../app/settings';
import type { ConceptText } from '../i18n/stages';
import { ko } from '../i18n/ko';
import { button, el, metal, pic } from './dom';
import { dimBackdrop } from './menu';
import { keyNav } from './nav';

/** 처음 보는 카드는 이만큼 지나야 넘어간다 (spec 3.7) */
const READ_MS = 3000;

/** 시작 전 개념 카드 */
export function conceptCard(
  id: string,
  c: ConceptText,
  first: boolean,
  on: { start: () => void; back: () => void },
): HTMLElement {
  const start = button(ko.play.start, on.start, true);
  const how = (phone ? ko.howTouch : ko.how)(settings.confirm)[id];
  const root = el(
    'div',
    { class: 'page' },
    dimBackdrop(),
    el(
      'section',
      { class: 'panel concept' },
      pic(`concept_${c.art}`, 256, 192, 3, 'concept-art'),
      el(
        'div',
        { class: 'concept-text' },
        el('p', { class: 'concept-name', text: `${id} · ${c.name}` }),
        metal('concept-formula', c.formula, 'charged'),
        el('p', { class: 'concept-hint', text: c.hint }),
        how
          ? el('ul', { class: 'concept-how' }, ...how.map((line) => el('li', { text: line })))
          : null,
        el('div', { class: 'concept-buttons' }, button(ko.back, on.back), start),
      ),
    ),
  );
  // 긴 식은 한 줄에 들어가게 줄인다.
  if (c.formula.length > 12) root.querySelector('.concept-formula')!.classList.add('long');
  keyNav(root, on.back);
  if (first) {
    start.disabled = true;
    window.setTimeout(() => {
      start.disabled = false;
      if (root.isConnected) start.focus();
    }, READ_MS);
  } else queueMicrotask(() => start.focus());
  return root;
}
