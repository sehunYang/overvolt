import './ui/style.css';
import './ui/screens.css';
import { App } from './app/app';
import { ko } from './i18n/ko';
import { Atlas } from './render/atlas';
import { WORLD_H, WORLD_W } from './render/layout';
import { Pipeline } from './render/pipeline';
import { el } from './ui/dom';

async function start(root: HTMLElement): Promise<void> {
  const canvas = el('canvas');
  canvas.id = 'view';
  const ui = el('div');
  ui.id = 'ui';
  root.replaceChildren(canvas, ui);
  const [pipeline, atlas] = await Promise.all([Pipeline.create(canvas), Atlas.load()]);

  // 16:9를 지키며 창에 맞춘다. 글자 층은 1920×1080을 통째로 줄이고 늘린다.
  const fit = () => {
    const k = Math.min(window.innerWidth / 1920, window.innerHeight / 1080);
    const w = Math.round(1920 * k);
    const h = Math.round(1080 * k);
    const left = Math.floor((window.innerWidth - w) / 2);
    const top = Math.floor((window.innerHeight - h) / 2);
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    pipeline.resize(Math.round(w * ratio), Math.round(h * ratio));
    for (const e of [canvas, ui]) Object.assign(e.style, { left: `${left}px`, top: `${top}px` });
    Object.assign(canvas.style, { width: `${w}px`, height: `${h}px` });
    ui.style.transform = `scale(${w / WORLD_W / 1.5}, ${h / WORLD_H / 1.5})`;
  };
  fit();
  window.addEventListener('resize', fit);

  const app = new App(canvas, ui, pipeline, atlas);
  let before = performance.now();
  const loop = (now: number) => {
    const ms = now - before;
    before = now;
    app.frame(ms);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

const root = document.querySelector<HTMLElement>('#app')!;
start(root).catch((e: unknown) => {
  console.error(e);
  root.replaceChildren(el('div', { class: 'message', text: ko.error }));
});
