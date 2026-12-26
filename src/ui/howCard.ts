import { phone } from '../app/device';
import { settings } from '../app/settings';
import { ko } from '../i18n/ko';
import { button, el, strip } from './dom';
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

/** 새 조작이 나오는 스테이지. 들어갈 때마다 보여 준다 */
const LESSONS: Record<string, Demo[] | undefined> = {
  '1-1': ['wire', 'erase'],
  '1-2': ['place', 'switch', 'hurry'],
  '1-3': ['discard', 'move'],
  '1-4': ['rotate'],
  '2-4': ['rheo'],
  '2-6': ['cap'],
};

export const hasLesson = (id: string): boolean => !!LESSONS[id];

/** 조작 안내. 게임 화면 위에 뜨고, 확인을 눌러야 3·2·1이 시작된다 */
export function howOverlay(id: string, onOk: () => void): HTMLElement {
  const t = ko.how;
  const demos = LESSONS[id]!.map((d): Demo => (d === 'place' && settings.confirm ? 'confirm' : d));
  const text = phone ? t.touch : t.pc;
  const ok = button(
    t.ok,
    () => {
      root.remove();
      onOk();
    },
    true,
  );
  const root = el(
    'div',
    { class: 'overlay how-over' },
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
      el('div', { class: 'concept-buttons' }, ok),
    ),
  );
  keyNav(root, undefined, true);
  queueMicrotask(() => ok.focus());
  return root;
}
