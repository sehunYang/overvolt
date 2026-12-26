import { isOpen, type Best } from '../app/progress';
import { ko } from '../i18n/ko';
import { button, el, metal, pic, playStrip, px, strip } from './dom';
import { dimBackdrop } from './menu';
import { keyNav } from './nav';
import { pixelText } from './pixelText';

const K = 1.5;
const W = 176;
const H = 115;
const ROWS = [196, 430];
/** 판 옆 도선 줄(이름 칸 가운데) */
const WIRE_Y = 66;

/** 두 줄에 뱀처럼 이어 놓는다: 윗줄은 왼쪽부터, 아랫줄은 오른쪽부터 */
function layout(count: number): (i: number) => [number, number] {
  const cols = Math.ceil(count / 2);
  const gap = Math.min(60, Math.floor((1200 - cols * W) / (cols - 1)));
  const x0 = Math.round((1280 - cols * W - (cols - 1) * gap) / 2) - 6;
  return (i) => {
    const row = Math.floor(i / cols);
    const c = i % cols;
    return [x0 + (row % 2 ? cols - 1 - c : c) * (W + gap), ROWS[row]!];
  };
}

function wire(x0: number, y0: number, x1: number, y1: number, lit: boolean): HTMLElement {
  const flat = y0 === y1;
  const left = Math.min(x0, x1);
  const top = Math.min(y0, y1);
  const back = x1 < x0;
  return el('div', {
    class: `link ${flat ? 'flat' : 'tall'}${lit ? ' lit' : ''}${back ? ' back' : ''}`,
    style: {
      left: px((flat ? left : left - 2) * K),
      top: px((flat ? top - 2 : top) * K),
      width: px((flat ? Math.abs(x1 - x0) : 5) * K),
      height: px((flat ? 5 : Math.abs(y1 - y0)) * K),
    },
  });
}

const chapterOf = (id: string) => Number(id.split('-')[0]);

/** 스테이지 선택. 챕터마다 한 장씩 넘긴다. fresh = 방금 새로 열린 스테이지 */
export function stageSelect(
  all: readonly string[],
  best: ReadonlyMap<string, Best>,
  opt: { all: boolean; focus: string | null; fresh: string | null },
  on: { pick: (id: string) => void; back: () => void },
): HTMLElement {
  const t = ko.select;
  const open = (id: string) => opt.all || isOpen(all, id, best);
  const latest = [...all].reverse().find((id) => open(id)) ?? all[0]!;
  const want = opt.fresh ?? opt.focus ?? (opt.all ? all[0]! : latest);
  const chapter = chapterOf(want);
  const ids = all.filter((id) => chapterOf(id) === chapter);
  /** 옆 챕터로. 새로 열린 표시는 한 번만 보인다 */
  const turn = (to: number) => {
    const first = all.filter((id) => chapterOf(id) === to);
    const focus = [...first].reverse().find((id) => open(id)) ?? first[0]!;
    root.replaceWith(stageSelect(all, best, { ...opt, focus, fresh: null }, on));
  };
  const other = all.map(chapterOf).find((c) => c !== chapter);
  const place = layout(ids.length);
  const root = el('div', { class: 'page select' }, dimBackdrop());
  ids.slice(1).forEach((id, i) => {
    const [ax, ay] = place(i);
    const [bx, by] = place(i + 1);
    const lit = open(id);
    if (ay === by) {
      const fwd = bx > ax;
      root.append(
        wire(fwd ? ax + W - 4 : ax + 4, ay + WIRE_Y, fwd ? bx + 4 : bx + W - 4, ay + WIRE_Y, lit),
      );
    } else {
      const x = ax + W + 16;
      root.append(
        wire(ax + W - 4, ay + WIRE_Y, x + 3, ay + WIRE_Y, lit),
        wire(x, ay + WIRE_Y - 2, x, by + WIRE_Y + 3, lit),
        wire(x + 3, by + WIRE_Y, bx + W - 4, by + WIRE_Y, lit),
      );
    }
  });
  const plates = ids.map((id, i) => {
    const [x, y] = place(i);
    const boss = id.endsWith('B');
    const name = boss ? ko.boss.name : id;
    const can = open(id);
    const stars = best.get(id)?.stars ?? 0;
    const face = pic('plate_states', W, H, K, 'face');
    face.style.backgroundSize = `${W * 6 * K}px ${H * K}px`;
    const frame = boss && stars === 0 ? 5 : can ? 1 + stars : 0;
    face.style.backgroundPosition = `${-frame * W * K}px 0`;
    const glow = strip('plate_select', { w: W, h: H, n: 8, fps: 6.7, scale: K, loop: true });
    glow.classList.add('glow');
    // 고름 움직임은 빈 판 그림이라, 별(아직 못 깬 보스는 경고 띠)을 그 위에 다시 얹는다.
    const keep = face.cloneNode() as HTMLElement;
    const [top, bottom] = stars > 0 ? [82, 8] : boss ? [31, 34] : [H, 0];
    keep.style.clipPath = `inset(${top * K}px ${8 * K}px ${bottom * K}px)`;
    const b = el('button', { class: 'plate' }, face, glow, keep);
    b.type = 'button';
    b.setAttribute('aria-label', can ? name : `${name} ${t.locked}`);
    Object.assign(b.style, {
      left: px(x * K),
      top: px(y * K),
      width: px(W * K),
      height: px(H * K),
    });
    if (can) {
      b.append(metal(boss ? 'no boss' : 'no', name));
      b.addEventListener('click', () => on.pick(id));
      b.addEventListener('pointerenter', () => b.focus());
    } else {
      b.disabled = true;
      if (boss) {
        face.classList.add('dim');
        b.append(pic('padlock', 49, 64, K, 'lock'));
      }
    }
    if (id === opt.fresh) {
      const o = { w: W, h: 129, n: 14, fps: 10, scale: K, delay: 350 };
      const fx = strip('plate_unlock', o);
      fx.classList.add('unlock');
      b.classList.add('opening');
      b.append(fx);
      void playStrip(fx, 'plate_unlock', o)
        .finished.then(() => {
          fx.remove();
          b.classList.remove('opening');
        })
        .catch(() => undefined);
    }
    return b;
  });
  const total = ids.reduce((n, id) => n + (best.get(id)?.stars ?? 0), 0);
  const parts: (Node | null)[] = [
    ...plates,
    el(
      'header',
      { class: 'select-head' },
      pixelText('chapter', t.chapter(chapter), { size: 48, dot: 2 }),
      el('p', { text: t.chapterNames[chapter - 1]! }),
    ),
    el(
      'div',
      { class: 'select-stars' },
      pic('star_on', 148, 145, 0.38),
      metal('', `${total} / ${ids.length * 3}`, 'charged'),
    ),
    el('p', { class: 'select-keys', text: t.keys }),
    el('div', { class: 'select-back' }, button(ko.back, on.back)),
    other
      ? el(
          'div',
          { class: 'select-turn' },
          button(t.chapter(other), () => turn(other)),
        )
      : null,
  ];
  for (const p of parts) if (p) root.append(p);
  keyNav(root, on.back);
  queueMicrotask(() => plates[ids.indexOf(want)]?.focus());
  return root;
}
