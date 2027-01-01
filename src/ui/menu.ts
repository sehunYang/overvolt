import { canFullscreen, isFullscreen, phone, toggleFullscreen } from '../app/device';
import { ko } from '../i18n/ko';
import { button, el, pic, strip } from './dom';
import { keyNav } from './nav';

function item(label: string, onClick: (() => void) | null): HTMLButtonElement {
  const glow = strip('btn_select', { w: 112, h: 32, n: 12, fps: 7.5, scale: 4, loop: true });
  glow.classList.add('glow');
  const b = el('button', { class: 'menu-item' }, glow, el('span', { class: 'label', text: label }));
  b.type = 'button';
  if (onClick) b.addEventListener('click', onClick);
  else b.disabled = true;
  // 마우스를 올린 버튼이 곧 고른 버튼이다.
  b.addEventListener('pointerenter', () => b.focus());
  return b;
}

/** 전체 화면 켜고 끄기(휴대폰) */
function fullscreenButton(): HTMLButtonElement {
  const t = ko.phone;
  const label = () => (isFullscreen() ? t.leaveFullscreen : t.fullscreen);
  const b = button(label(), toggleFullscreen);
  b.classList.add('menu-full');
  const update = () => {
    if (b.isConnected) b.firstElementChild!.textContent = label();
    else document.removeEventListener('fullscreenchange', update);
  };
  document.addEventListener('fullscreenchange', update);
  return b;
}

/** 간판 글씨. 글자의 결이 보이게 배경보다 두 배 촘촘하다(1도트 = 2 px) */
function title(): HTMLElement {
  const s = strip('title_idle', { w: 480, h: 87, n: 24, fps: 8, scale: 2, loop: true });
  s.classList.add('menu-title');
  s.setAttribute('role', 'img');
  s.setAttribute('aria-label', 'OVERVOLT');
  return s;
}

/** 메인 메뉴 */
export function mainMenu(on: {
  start: () => void;
  arcade: () => void;
  settings: () => void;
}): HTMLElement {
  const start = item(ko.menu.start, on.start);
  const root = el(
    'div',
    { class: 'page menu-page' },
    strip('menu_loop', { w: 480, h: 270, n: 32, fps: 7.5, scale: 4, loop: true }),
    strip('logo_idle', { w: 256, h: 256, n: 16, fps: 6.7, scale: 2, loop: true }),
    title(),
    el(
      'div',
      { class: 'menu-items' },
      start,
      item(ko.menu.arcade, on.arcade),
      item(ko.menu.settings, on.settings),
    ),
    phone && canFullscreen() ? fullscreenButton() : null,
    !phone && canFullscreen() ? el('p', { class: 'menu-keys', text: ko.menu.keys }) : null,
  );
  root.children[1]!.classList.add('menu-logo');
  keyNav(root);
  queueMicrotask(() => start.focus());
  return root;
}

/** 어둡게 깐 메뉴 배경(스테이지 선택, 개념 카드) */
export const dimBackdrop = () => pic('bg_menu', 480, 270, 4, 'backdrop');
