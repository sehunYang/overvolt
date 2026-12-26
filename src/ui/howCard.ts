import { phone } from '../app/device';
import { settings } from '../app/settings';
import { ko } from '../i18n/ko';
import { button, el, strip } from './dom';
import { dimBackdrop } from './menu';
import { keyNav } from './nav';
import { pixelText } from './pixelText';

/** 움직이는 그림의 장 수(tools/art/howto.py) */
const FRAMES = {
  wire: 30,
  erase: 30,
  place: 24,
  confirm: 34,
  switch: 30,
  discard: 28,
  hurry: 30,
  rotate: 30,
  move: 36,
  rheo: 36,
  cap: 30,
} as const;
type Demo = keyof typeof FRAMES;

/** 새 조작이 처음 필요한 스테이지에서 한 번 보여 준다 */
const LESSONS: Record<string, Demo[] | undefined> = {
  '1-1': ['wire', 'erase'],
  '1-2': ['place', 'switch', 'hurry'],
  '1-3': ['discard', 'move'],
  '1-4': ['rotate'],
  '2-4': ['rheo'],
  '2-6': ['cap'],
};

export const hasLesson = (id: string): boolean => !!LESSONS[id];

/** 조작 안내: 게임 그림으로 만든 짧은 움직임과 한 줄 설명 */
export function howCard(id: string, on: { start: () => void; back: () => void }): HTMLElement {
  const t = ko.how;
  const demos = LESSONS[id]!.map((d): Demo => (d === 'place' && settings.confirm ? 'confirm' : d));
  const text = phone ? t.touch : t.pc;
  const start = button(ko.play.start, on.start, true);
  const root = el(
    'div',
    { class: 'page' },
    dimBackdrop(),
    el(
      'section',
      { class: 'panel how' },
      pixelText('how-title', t.title, { size: 48, dot: 2, gap: 0.06 }),
      el(
        'div',
        { class: 'how-row' },
        ...demos.map((d) =>
          el(
            'figure',
            {},
            el(
              'div',
              { class: 'how-view' },
              strip(`how_${d}_${phone ? 'touch' : 'pc'}`, {
                w: 288,
                h: 192,
                n: FRAMES[d],
                fps: 10,
                scale: demos.length > 2 && !phone ? 1.5 : 2,
                loop: true,
              }),
            ),
            el('figcaption', { text: text[d] }),
          ),
        ),
      ),
      el('div', { class: 'concept-buttons' }, button(ko.back, on.back), start),
    ),
  );
  keyNav(root, on.back);
  queueMicrotask(() => start.focus());
  return root;
}
