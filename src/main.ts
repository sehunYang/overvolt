import './ui/style.css';
import './ui/screens.css';
import './ui/phone.css';
import { App } from './app/app';
import { phone } from './app/device';
import { ko } from './i18n/ko';
import { Atlas } from './render/atlas';
import { DOM_K, PHONE, WORLD_H, WORLD_W } from './render/layout';
import { Pipeline } from './render/pipeline';
import { el } from './ui/dom';
import { turnNotice } from './ui/turnNotice';

async function start(root: HTMLElement): Promise<void> {
  const canvas = el('canvas');
  canvas.id = 'view';
  const ui = el('div');
  ui.id = 'ui';
  const turn = turnNotice();
  root.replaceChildren(canvas, ui, turn);
  document.documentElement.classList.toggle('phone', phone);
  if (phone) document.addEventListener('contextmenu', (e) => e.preventDefault());
  const [pipeline, atlas] = await Promise.all([Pipeline.create(canvas), Atlas.load()]);

  // PC는 16:9를 지키며 창에 맞춘다. 휴대폰은 세로 720도트를 지키고 화면 비율만큼 양옆을 넓힌다.
  // 글자 층은 가운데 1920×1080을 통째로 줄이고 늘리며, 양옆 여백은 CSS의 --side로 쓴다.
  const fit = () => {
    const { innerWidth: vw, innerHeight: vh } = window;
    const wide = 2 * Math.round((WORLD_H * vw) / vh / 2);
    const width = phone ? Math.max(PHONE.minW, Math.min(PHONE.maxW, wide)) : WORLD_W;
    const k = Math.min(vw / width, vh / WORLD_H);
    const w = Math.round(width * k);
    const h = Math.round(WORLD_H * k);
    const left = Math.floor((vw - w) / 2);
    const top = Math.floor((vh - h) / 2);
    const ratio = Math.min(phone ? 3 : 2, window.devicePixelRatio || 1);
    pipeline.resize(Math.round(w * ratio), Math.round(h * ratio), width);
    Object.assign(canvas.style, {
      left: `${left}px`,
      top: `${top}px`,
      width: `${w}px`,
      height: `${h}px`,
    });
    const scale = w / width;
    Object.assign(ui.style, { left: `${left + pipeline.side * scale}px`, top: `${top}px` });
    ui.style.transform = `scale(${scale / DOM_K}, ${h / WORLD_H / DOM_K})`;
    ui.style.setProperty('--side', `${pipeline.side * DOM_K}px`);
    ui.style.setProperty('--cover', String(width / WORLD_W));
    turn.hidden = !phone || vw >= vh;
    if (!turn.hidden) app?.pause();
    app?.resized();
  };
  let app: App | null = null;
  fit();
  window.addEventListener('resize', fit);

  app = new App(canvas, ui, pipeline, atlas);
  let before = performance.now();
  const loop = (now: number) => {
    const ms = now - before;
    before = now;
    if (turn.hidden) app.frame(ms);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

const root = document.querySelector<HTMLElement>('#app')!;
start(root).catch((e: unknown) => {
  console.error(e);
  root.replaceChildren(el('div', { class: 'message', text: ko.error }));
});
