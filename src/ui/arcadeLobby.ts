import type { ArcadeBest } from '../app/progress';
import { ko } from '../i18n/ko';
import { button, el } from './dom';
import { dimBackdrop } from './menu';
import { keyNav } from './nav';
import { num } from './overlays';
import { pixelText } from './pixelText';

/** 아케이드 시작 전: 규칙과 이 기기의 최고 기록 */
export function arcadeLobby(
  best: ArcadeBest | null,
  on: { start: () => void; back: () => void },
): HTMLElement {
  const t = ko.arcade;
  const start = button(ko.play.start, on.start, true);
  const root = el(
    'div',
    { class: 'page' },
    dimBackdrop(),
    el(
      'section',
      { class: 'panel lobby' },
      pixelText('lobby-title', t.title, { size: 76, dot: 2, gap: 0.06 }),
      el(
        'p',
        { class: 'lobby-best' },
        el('span', { text: t.best }),
        el('b', { text: best ? t.bestLine(num(best.score), best.level) : t.noBest }),
      ),
      el('ul', { class: 'concept-how' }, ...t.rules.map((text) => el('li', { text }))),
      el('div', { class: 'concept-buttons' }, button(ko.back, on.back), start),
    ),
  );
  keyNav(root, on.back);
  queueMicrotask(() => start.focus());
  return root;
}
