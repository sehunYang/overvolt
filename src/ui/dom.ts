import { DOM_K } from '../render/layout';

type Attrs = { class?: string; text?: string; style?: Partial<CSSStyleDeclaration> };

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Attrs = {},
  ...children: (Node | null)[]
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (attrs.class) e.className = attrs.class;
  if (attrs.text !== undefined) e.textContent = attrs.text;
  if (attrs.style) Object.assign(e.style, attrs.style);
  for (const c of children) if (c) e.append(c);
  return e;
}

export const px = (v: number) => `${v}px`;
/** 세계 도트 좌표 → 1920×1080 화면 좌표 */
export const dom = (dots: number) => px(dots * DOM_K);

const art = (name: string) => `url(${import.meta.env.BASE_URL}art/ui/${name}.png)`;

/** 불러 둔 그림. 잡고 있어야 브라우저가 버리지 않는다 */
const kept = new Map<string, HTMLImageElement>();

/** 나중에 갑자기 뜨는 그림을 미리 불러 둔다. 처음 뜰 때 배경이 비었다가 나타나는 것을 막는다 */
export function preload(...names: string[]): void {
  for (const name of names) {
    if (kept.has(name)) continue;
    const img = new Image();
    img.src = `${import.meta.env.BASE_URL}art/ui/${name}.png`;
    kept.set(name, img);
    img.decode().catch(() => kept.delete(name));
  }
}

export interface StripOptions {
  /** 한 장의 크기(도트) */
  w: number;
  h: number;
  n: number;
  fps: number;
  /** 1도트를 몇 px로 */
  scale: number;
  loop?: boolean;
  delay?: number;
}

/** 도트 움직임 한 줄(가로로 이어 붙인 장)을 보여 주는 칸 */
export function strip(name: string, o: StripOptions): HTMLDivElement {
  const e = el('div', { class: 'strip' });
  playStrip(e, name, o);
  return e;
}

export function playStrip(e: HTMLElement, name: string, o: StripOptions): Animation {
  Object.assign(e.style, {
    width: px(o.w * o.scale),
    height: px(o.h * o.scale),
    backgroundImage: art(name),
    backgroundSize: `${o.w * o.n * o.scale}px ${o.h * o.scale}px`,
  });
  for (const a of e.getAnimations()) a.cancel();
  return e.animate(
    [{ backgroundPosition: '0 0' }, { backgroundPosition: `${-(o.n - 1) * o.w * o.scale}px 0` }],
    {
      duration: (o.n / o.fps) * 1000,
      easing: o.n > 1 ? `steps(${o.n}, jump-none)` : 'linear',
      iterations: o.loop ? Infinity : 1,
      delay: o.delay ?? 0,
      fill: 'both',
    },
  );
}

/** 움직이지 않는 그림 한 장 */
export function pic(name: string, w: number, h: number, scale: number, cls = ''): HTMLDivElement {
  return el('div', {
    class: `pic ${cls}`,
    style: {
      width: px(w * scale),
      height: px(h * scale),
      backgroundImage: art(name),
      backgroundSize: '100% 100%',
    },
  });
}

/** 금속 글자 */
export const metal = (cls: string, text: string, tone: 'metal' | 'charged' = 'metal') =>
  el('div', { class: `${cls} ${tone}` }, el('span', { text }));

/** 쇠판 버튼. onClick이 없으면 아직 만들지 않은 화면이라 눌리지 않는다. */
export function button(label: string, onClick: (() => void) | null, primary = false) {
  const b = el('button', { class: `btn${primary ? ' primary' : ''}` }, el('span', { text: label }));
  b.type = 'button';
  if (onClick) b.addEventListener('click', onClick);
  else b.disabled = true;
  return b;
}
