import type { BossDef } from '../game';
import { ko } from '../i18n/ko';
import { button, el, playStrip, preload, strip } from './dom';
import { keyNav } from './nav';
import { pixelText } from './pixelText';

const ART = { w: 480, h: 270, scale: 4 };
/** 잠든 기계 앞에서 경보가 울리는 시간, 깨어난 뒤 안내가 뜨기까지 ms */
const ALARM = 2300;
const AWAKE = 1150;

/**
 * 보스 방에 들어선다: 어둠 속의 기계 → WARNING 경보 → 기계가 깨어남 → 안내와 시작 버튼.
 * 경보 중에 누르거나 Enter를 치면 바로 넘어간다.
 */
export function bossCard(
  id: string,
  def: BossDef,
  on: { start: () => void; back: () => void },
): HTMLElement {
  const t = ko.boss;
  const chapter = id.split('-')[0]!;
  const start = button(ko.play.start, on.start, true);
  const art = strip(`boss_${chapter}_dark`, { ...ART, n: 1, fps: 1 });
  art.classList.add('boss-art');
  // 깨어나는 순간에 그림이 비지 않게 미리 읽는다.
  for (const k of ['wake', 'loop']) preload(`boss_${chapter}_${k}`);
  const band = (where: string) => el('div', { class: `boss-band ${where}` });
  const warning = el(
    'div',
    { class: 'boss-warning' },
    pixelText('boss-word', 'WARNING', { size: 210, dot: 5, tone: 'hot', gap: 0.08 }),
    el('p', { text: t.alarm }),
  );
  const alarm = el('div', { class: 'boss-alarm' });
  const flash = el('div', { class: 'boss-flash' });
  const card = el(
    'section',
    { class: 'panel boss-card' },
    pixelText('lobby-title', t.name(id), { size: 76, dot: 2, tone: 'hot', gap: 0.06 }),
    el('p', { class: 'boss-lead', text: t.lead(def.steps.length) }),
    el('ul', {}, ...t.rules.map((text) => el('li', { text }))),
    el('div', { class: 'concept-buttons' }, button(ko.back, on.back), start),
  );
  const root = el(
    'div',
    { class: 'page boss-page alarmed' },
    art,
    alarm,
    band('top'),
    band('bottom'),
    warning,
    card,
    flash,
  );

  let stage: 'alarm' | 'wake' | 'ready' = 'alarm';
  let timer = 0;
  const ready = () => {
    if (stage === 'ready') return;
    stage = 'ready';
    window.clearTimeout(timer);
    root.classList.remove('alarmed');
    root.classList.add('ready');
    playStrip(art, `boss_${chapter}_loop`, { ...ART, n: 16, fps: 9, loop: true });
    // 아래에서 올라오는 중인 버튼을 따라 화면이 밀려 올라가지 않게 한다.
    start.focus({ preventScroll: true });
  };
  const wake = () => {
    if (stage !== 'alarm') return;
    stage = 'wake';
    window.clearTimeout(timer);
    root.classList.add('awake');
    playStrip(art, `boss_${chapter}_wake`, { ...ART, n: 10, fps: 10 });
    timer = window.setTimeout(ready, AWAKE);
  };
  timer = window.setTimeout(wake, ALARM);
  // 화면을 떠나면 남은 시계가 저절로 헛돈다(이미 떨어진 요소만 건드린다).
  root.addEventListener('pointerdown', () => (stage === 'alarm' ? wake() : undefined));
  root.addEventListener('keydown', (e) => {
    if (e.code === 'Enter' && stage !== 'ready') {
      e.preventDefault();
      if (stage === 'alarm') wake();
      else ready();
    }
  });
  root.tabIndex = -1;
  keyNav(root, on.back);
  queueMicrotask(() => root.focus({ preventScroll: true }));
  return root;
}
