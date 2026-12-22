import './ui/style.css';
import { parseStage, type StageDef } from './game';
import { ko } from './i18n/ko';
import { PlayScreen } from './play/playScreen';
import { Atlas } from './render/atlas';
import { WORLD_H, WORLD_W } from './render/layout';
import { Pipeline } from './render/pipeline';
import { el } from './ui/dom';

const stageFiles = import.meta.glob<unknown>('../content/stages/*.json', {
  import: 'default',
  eager: true,
});

/** 1-1 … 1-9, 1-B, 2-1 … 순서 */
const stageIds = Object.keys(stageFiles)
  .map((p) => p.slice(p.lastIndexOf('/') + 1, -'.json'.length))
  .sort();

function loadStage(id: string): StageDef {
  const raw = stageFiles[`../content/stages/${id}.json`];
  if (!raw) throw new Error(`스테이지가 없습니다: ${id}`);
  return parseStage(raw);
}

async function start(app: HTMLElement): Promise<void> {
  const canvas = el('canvas');
  canvas.id = 'view';
  const ui = el('div');
  ui.id = 'ui';
  app.replaceChildren(canvas, ui);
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

  let id = new URLSearchParams(location.search).get('stage') ?? stageIds[0]!;
  let screen: PlayScreen;
  const open = () => {
    const next = stageIds[stageIds.indexOf(id) + 1];
    screen = new PlayScreen(loadStage(id), pipeline, atlas, canvas, ui, {
      restart: () => {
        screen.destroy();
        open();
      },
      next: next
        ? () => {
            id = next;
            history.replaceState(null, '', `?stage=${id}`);
            screen.destroy();
            open();
          }
        : null,
    });
    // 개발용: 브라우저 콘솔과 자동 확인에서 상태를 본다.
    if (import.meta.env.DEV) (window as unknown as { overvolt: PlayScreen }).overvolt = screen;
  };
  open();

  let before = performance.now();
  const loop = (now: number) => {
    const ms = now - before;
    before = now;
    screen.frame(ms);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

const app = document.querySelector<HTMLElement>('#app')!;
start(app).catch((e: unknown) => {
  console.error(e);
  app.replaceChildren(el('div', { class: 'message', text: ko.error }));
});
