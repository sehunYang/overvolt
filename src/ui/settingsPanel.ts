import { change, settings } from '../app/settings';
import { ko } from '../i18n/ko';
import { button, el, metal, pic, playStrip, px, strip } from './dom';
import { keyNav } from './nav';

/** 조작반 1도트 = 2 px (시안 v3.74) */
const K = 2;
const ROW_Y = [99, 150, 201, 252];
/** 오른쪽 스위치 다섯 줄 */
const SWITCH_Y = [94, 134, 174, 214, 254];

const at = (x: number, y: number, w?: number, h?: number): Partial<CSSStyleDeclaration> => ({
  left: px(x * K),
  top: px(y * K),
  ...(w === undefined ? {} : { width: px(w * K) }),
  ...(h === undefined ? {} : { height: px(h * K) }),
});
function put<T extends HTMLElement>(e: T, x: number, y: number): T {
  Object.assign(e.style, at(x, y));
  return e;
}
const label = (text: string, x: number, y: number) =>
  el('span', { class: 'set-label', text, style: at(x, y) });

function volume(key: 'music' | 'sfx', name: string, y: number): HTMLElement[] {
  const lit = strip('set_fader_lit', { w: 140, h: 23, n: 8, fps: 10, scale: K, loop: true });
  const clip = el('div', { class: 'set-clip', style: at(90, y - 11, 140, 23) }, lit);
  const cap = pic('set_fader_cap', 17, 31, K);
  const hold = strip('set_fader_cap_hold', { w: 23, h: 37, n: 6, fps: 10, scale: K, loop: true });
  const num = el('span', { class: 'set-num', style: at(229, y, 26) });
  const input = el('input', { class: 'set-range', style: at(104, y - 18, 112, 36) });
  Object.assign(input, { type: 'range', min: '0', max: '100', step: '10', ariaLabel: name });
  const show = (held: boolean) => {
    const v = settings[key];
    const x = 20 + (v * 99) / 100;
    clip.style.width = px(x * K);
    put(cap, 90 + x - 8, y - 15);
    put(hold, 90 + x - 11, y - 18);
    cap.hidden = held;
    hold.hidden = !held;
    num.textContent = String(v);
    input.value = String(v);
  };
  let held = false;
  const grip = (on: boolean) => () => show((held = on));
  input.addEventListener('input', () => {
    change(key, Number(input.value));
    show(held);
  });
  input.addEventListener('pointerdown', grip(true));
  for (const e of ['pointerup', 'pointercancel', 'blur']) input.addEventListener(e, grip(false));
  show(false);
  return [
    label(name, 44, y),
    put(pic('set_fader', 140, 23, K), 90, y - 11),
    clip,
    cap,
    hold,
    num,
    input,
  ];
}

function toggle(
  key: 'confirm' | 'reduceMotion' | 'arrows' | 'bands' | 'softDark',
  text: { name: string; hint: string },
  y: number,
): HTMLElement {
  const lever = el('div', { class: 'strip', style: { position: 'absolute' } });
  const rest = () => {
    if (settings[key]) {
      put(lever, 396 - 266, 0);
      playStrip(lever, 'set_toggle_glow', { w: 68, h: 39, n: 8, fps: 6.7, scale: K, loop: true });
    } else {
      put(lever, 402 - 266, 6);
      playStrip(lever, 'set_toggle', { w: 56, h: 27, n: 1, fps: 1, scale: K });
    }
  };
  const b = el(
    'button',
    { class: 'set-toggle', style: at(266, y - 19, 200, 39) },
    el('span', { class: 'set-name', text: text.name }),
    el('span', { class: 'set-hint', text: text.hint }),
    lever,
  );
  b.type = 'button';
  b.setAttribute('role', 'switch');
  b.setAttribute('aria-checked', String(settings[key]));
  b.addEventListener('click', () => {
    change(key, !settings[key]);
    b.setAttribute('aria-checked', String(settings[key]));
    put(lever, 396 - 266, 0);
    const name = settings[key] ? 'set_toggle_turn_on' : 'set_toggle_turn_off';
    playStrip(lever, name, { w: 68, h: 39, n: 7, fps: 16, scale: K })
      .finished.then(rest)
      .catch(() => undefined);
  });
  rest();
  return b;
}

/** 설정 조작반. 멈춤 메뉴나 첫 메뉴 위에 뜬다. */
export function settingsPanel(onClose: () => void): HTMLElement {
  const t = ko.settings;
  const [y0, y1, y2, y3] = ROW_Y as [number, number, number, number];
  const close = () => {
    root.remove();
    onClose();
  };
  const sheen = strip('set_panel_idle', { w: 317, h: 48, n: 16, fps: 5, scale: K, loop: true });
  const korean = strip('set_key_glow', { w: 62, h: 35, n: 8, fps: 5, scale: K, loop: true });
  const back = button(ko.back, close);
  const root = el(
    'div',
    { class: 'overlay dark settings' },
    el(
      'section',
      { class: 'set-panel', style: { width: px(500 * K), height: px(327 * K) } },
      pic('set_panel', 500, 327, K),
      put(sheen, 92, 20),
      Object.assign(metal('set-title', t.title, 'charged')),
      el('i', { class: 'set-line tall', style: at(258, 82, 1, 188) }),
      ...[125, 176, 227].map((y) => el('i', { class: 'set-line', style: at(42, y, 206, 1) })),
      ...[114, 154, 194, 234].map((y) => el('i', { class: 'set-line', style: at(270, y, 190, 1) })),
      label(t.language, 44, y0),
      put(korean, 104, y0 - 17),
      el(
        'span',
        { class: 'set-key charged', style: at(104, y0, 62) },
        el('span', { text: '한국어' }),
      ),
      put(pic('set_key', 62, 35, K, 'off'), 174, y0 - 17),
      el('span', { class: 'set-key en', text: 'English', style: at(174, y0 - 6, 62) }),
      el('span', { class: 'set-key soon', text: ko.soon, style: at(174, y0 + 6, 62) }),
      ...volume('music', t.music, y1),
      ...volume('sfx', t.sfx, y2),
      el('div', { class: 'set-back', style: at(80, y3 - 18) }, back),
      ...(['confirm', 'reduceMotion', 'arrows', 'bands', 'softDark'] as const).map((key, i) =>
        toggle(key, t[key], SWITCH_Y[i]!),
      ),
    ),
  );
  keyNav(root, close, true);
  queueMicrotask(() => back.focus());
  return root;
}
