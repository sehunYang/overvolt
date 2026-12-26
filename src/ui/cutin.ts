import type { WheatstoneMatch } from '../sim';
import { ko } from '../i18n/ko';
import { el, playStrip } from './dom';
import { pixelText } from './pixelText';

const ART = { w: 480, h: 150, scale: 2 };

/** WHEATSTONE BALANCED 컷인(spec 5). 값은 팔에 놓인 저항 그대로, 미지 저항은 Rx로 적는다. */
export async function wheatstoneCutin(
  ui: HTMLElement,
  m: WheatstoneMatch,
  hidden: ReadonlySet<string>,
  /** 아케이드: 판을 가리지 않게 작고 위쪽에 */
  light = false,
): Promise<void> {
  const [r1, r2, r3, r4] = m.arms.map((id, i) =>
    hidden.has(id) ? 'Rx' : String(Math.round(m.ohms[i]! * 10) / 10),
  );
  const art = el('div', { class: 'strip' });
  const root = el(
    'div',
    { class: `cutin${light ? ' light' : ''}` },
    pixelText('cutin-title', ko.wheatstone, { size: 72, dot: 3, tone: 'charged', gap: 0.06 }),
    art,
    pixelText('cutin-eq', `${r1} / ${r2} = ${r3} / ${r4}`, { size: 56, dot: 2, tone: 'charged' }),
  );
  ui.append(root);
  try {
    await playStrip(art, 'cutin_in', { ...ART, n: 12, fps: 14 }).finished;
    await playStrip(art, 'cutin_loop', { ...ART, n: 12, fps: 12 }).finished;
    root.classList.add('out');
    await playStrip(art, 'cutin_out', { ...ART, n: 8, fps: 16 }).finished;
  } catch {
    // 화면을 떠나면 움직임이 취소된다.
  }
  root.remove();
}
