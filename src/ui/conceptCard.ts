import type { ConceptText } from '../i18n/stages';
import { ko } from '../i18n/ko';
import { button, el, pic } from './dom';
import { dimBackdrop } from './menu';
import { keyNav } from './nav';
import { pixelText, plainText } from './pixelText';

/** 처음 보는 카드는 이만큼 지나야 넘어간다 (spec 3.7) */
const READ_MS = 2500;

/** 시작 전 개념 카드 */
export function conceptCard(
  id: string,
  c: ConceptText,
  first: boolean,
  on: { start: () => void; back: () => void; how: (() => void) | null },
): HTMLElement {
  const start = button(ko.play.start, on.start, true);
  const long = plainText(c.formula).length > 12;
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
        // 긴 식은 한 줄에 들어가게 줄인다.
        pixelText(
          `concept-formula${long ? ' long' : ''}`,
          c.formula,
          long ? { size: 46, dot: 1, tone: 'charged' } : { size: 84, dot: 2, tone: 'charged' },
        ),
        el('p', { class: 'concept-hint', text: c.hint }),
        el(
          'div',
          { class: 'concept-buttons' },
          button(ko.back, on.back),
          on.how ? button(ko.how.open, on.how) : null,
          start,
        ),
      ),
    ),
  );
  keyNav(root, on.back);
  if (first) {
    // 읽을 동안 버튼 아래 줄에 불이 차오르고, 다 차면 등이 켜지며 눌린다.
    start.disabled = true;
    start.classList.add('charging');
    const fill = el('i', { class: 'charge' });
    start.append(fill);
    fill.animate([{ clipPath: 'inset(76% 81% 8% 19%)' }, { clipPath: 'inset(76% 18% 8% 19%)' }], {
      duration: READ_MS,
      easing: 'linear',
      fill: 'both',
    });
    window.setTimeout(() => {
      start.disabled = false;
      start.classList.remove('charging');
      fill.remove();
      if (root.isConnected) start.focus();
    }, READ_MS);
  } else queueMicrotask(() => start.focus());
  return root;
}
