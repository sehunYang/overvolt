import { canFullscreen, enterFullscreen, isFullscreen } from '../app/device';
import { ko } from '../i18n/ko';
import { button, el } from './dom';

/**
 * 휴대폰을 세로로 들었을 때 화면을 덮는 안내. 누르면 가로 전체 화면으로 바꾼다.
 * 전체 화면을 못 쓰거나 이미 전체 화면이면 돌려 달라고만 한다.
 */
export function turnNotice(): HTMLElement {
  const text = el('p');
  const full = button(ko.phone.fullscreen, () => void enterFullscreen(), true);
  const root = el('div', { class: 'turn' }, el('div', { class: 'turn-phone' }), text, full);
  const refresh = () => {
    const offer = canFullscreen() && !isFullscreen();
    text.textContent = offer ? ko.phone.immerse : ko.phone.turn;
    full.hidden = !offer;
  };
  document.addEventListener('fullscreenchange', refresh);
  refresh();
  root.hidden = true;
  return root;
}
