import type { BossDef } from '../game';
import { ko } from '../i18n/ko';
import { City } from './city';
import { button, el } from './dom';
import { keyNav } from './nav';
import { pixelText } from './pixelText';

/** 경보가 울리고 첫 구역이 꺼지기까지, 다 꺼진 뒤 띠가 걷히기까지, 그 뒤 안내가 뜨기까지 ms */
const ALARM = 900;
const DARK = 500;
const OPEN = 350;

/**
 * Boss Stage 앞: WARNING 경보 속에서 도시가 구역마다 꺼지고, 캄캄해지면 안내와 시작 버튼이 나온다.
 * 경보 중에 누르거나 Enter를 치면 바로 넘어간다.
 */
export function bossCard(def: BossDef, on: { start: () => void; back: () => void }): HTMLElement {
  const t = ko.boss;
  const count = def.steps.length;
  const start = button(ko.play.start, on.start, true);
  const city = new City(count, count);
  const band = (where: string) => el('div', { class: `boss-band ${where}` });
  const card = el(
    'section',
    { class: 'panel boss-card' },
    pixelText('lobby-title', t.name, { size: 76, dot: 2, tone: 'hot', gap: 0.05 }),
    el('p', { class: 'boss-lead', text: t.lead(count) }),
    el('div', { class: 'concept-buttons' }, button(ko.back, on.back), start),
  );
  const root = el(
    'div',
    { class: 'page boss-page' },
    city.root,
    el('div', { class: 'boss-alarm' }),
    band('top'),
    band('bottom'),
    el(
      'div',
      { class: 'boss-warning' },
      pixelText('boss-word', 'WARNING', { size: 210, dot: 5, tone: 'hot', gap: 0.08 }),
    ),
    card,
  );

  let open = false;
  /** 띠를 걷고 안내를 띄운다. 남은 불도 이때 모두 꺼진다 */
  const reveal = () => {
    if (open) return;
    open = true;
    city.all(0);
    root.classList.add('awake');
    window.setTimeout(() => {
      root.classList.add('ready');
      // 아래에서 올라오는 중인 버튼을 따라 화면이 밀려 올라가지 않게 한다.
      if (root.isConnected) start.focus({ preventScroll: true });
    }, OPEN);
  };
  const wait = (ms: number) => new Promise((r) => window.setTimeout(r, ms));
  void (async () => {
    await city.ready.catch(() => undefined);
    await wait(ALARM);
    // 멀리서부터 가까이로 어둠이 다가온다.
    for (let i = count - 1; i >= 0 && !open && root.isConnected; i--) await city.turn(i, false);
    if (!open) await wait(DARK);
    reveal();
  })();
  root.addEventListener('pointerdown', reveal);
  root.addEventListener('keydown', (e) => {
    if (e.code !== 'Enter' || open) return;
    e.preventDefault();
    reveal();
  });
  root.tabIndex = -1;
  keyNav(root, on.back);
  queueMicrotask(() => root.focus({ preventScroll: true }));
  return root;
}
