import { canFullscreen, enterFullscreen } from '../app/device';
import { ko } from '../i18n/ko';
import { button, el } from './dom';

/** 휴대폰을 세로로 들었을 때 화면을 덮는 안내. 누르면 가로 전체 화면으로 바꾼다. */
export function turnNotice(): HTMLElement {
  const root = el(
    'div',
    { class: 'turn' },
    el('div', { class: 'turn-phone' }),
    el('p', { text: ko.phone.turn }),
    canFullscreen() ? button(ko.phone.landscape, () => void enterFullscreen(), true) : null,
  );
  root.hidden = true;
  return root;
}
