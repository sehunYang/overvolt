import { parseStage, type GameSession, type StageDef } from '../game';
import { stageText } from '../i18n/stages';
import { DebriefScreen } from '../play/debriefScreen';
import { PlayScreen } from '../play/playScreen';
import type { Atlas } from '../render/atlas';
import type { Pipeline } from '../render/pipeline';
import { conceptCard } from '../ui/conceptCard';
import { mainMenu } from '../ui/menu';
import { settingsPanel } from '../ui/settingsPanel';
import { stageSelect } from '../ui/stageSelect';
import { phoneQuery, startFullscreen } from './device';
import { isOpen, progress, record } from './progress';

const stageFiles = import.meta.glob<unknown>('../../content/stages/*.json', {
  import: 'default',
  eager: true,
});
/** 1-1 … 1-9, 1-B, 2-1 … 순서 */
const stageIds = Object.keys(stageFiles)
  .map((p) => p.slice(p.lastIndexOf('/') + 1, -'.json'.length))
  .sort();

function loadStage(id: string): StageDef {
  return parseStage(stageFiles[`../../content/stages/${id}.json`]);
}

/** 화면 오가기: 메뉴 → 스테이지 선택 → 개념 카드 → 플레이 → 결과 → 해설 → 다음 (spec 3.1) */
export class App {
  private play: PlayScreen | null = null;
  private debrief: DebriefScreen | null = null;
  private last: string | null = null;
  private fresh: string | null = null;
  /** 검토용: 주소에 ?open=all이면 모든 스테이지가 열린다 */
  private readonly all: boolean;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly ui: HTMLElement,
    private readonly pipeline: Pipeline,
    private readonly atlas: Atlas,
  ) {
    const q = new URLSearchParams(location.search);
    this.all = q.get('open') === 'all';
    const id = q.get('stage');
    if (id && stageIds.includes(id)) this.showStage(id);
    else this.showMenu();
  }

  frame(ms: number): void {
    this.play?.frame(ms);
    if (this.debrief) {
      this.debrief.frame(ms);
      this.pipeline.setBulbs(this.debrief.bulbs);
      this.pipeline.render();
    }
  }

  /** 화면이 가려지거나 세로로 돌아갔을 때 */
  pause(): void {
    this.play?.pauseNow();
  }

  /** 화면 폭이 바뀌었다 */
  resized(): void {
    this.play?.spread();
  }

  private clear(query: string): void {
    this.play?.destroy();
    this.debrief?.destroy();
    this.play = this.debrief = null;
    this.ui.replaceChildren();
    this.pipeline.setAnchor(false);
    this.canvas.style.visibility = 'hidden';
    const all = this.all ? 'open=all' : '';
    const s = [query, all, phoneQuery].filter(Boolean).join('&');
    history.replaceState(null, '', s ? `?${s}` : location.pathname);
  }

  private showMenu(): void {
    this.clear('');
    this.ui.append(
      mainMenu({
        start: () => {
          startFullscreen();
          this.showSelect();
        },
        settings: () => this.showSettings(),
      }),
    );
  }

  private showSettings(): void {
    const before = document.activeElement as HTMLElement | null;
    this.ui.append(settingsPanel(() => before?.focus()));
  }

  private showSelect(): void {
    this.clear('');
    const { all, last, fresh } = this;
    this.fresh = null;
    this.ui.append(
      stageSelect(
        stageIds,
        progress,
        { all, focus: last, fresh },
        {
          pick: (id) => {
            startFullscreen();
            this.showStage(id);
          },
          back: () => this.showMenu(),
        },
      ),
    );
  }

  /** 개념 카드가 있으면 카드부터 */
  private showStage(id: string): void {
    this.clear(`stage=${id}`);
    this.last = id;
    this.fresh = null;
    const concept = stageText[id]?.concept;
    if (!concept) {
      this.showPlay(id);
      return;
    }
    this.ui.append(
      conceptCard(id, concept, !progress.has(id), {
        start: () => {
          startFullscreen();
          this.showPlay(id);
        },
        back: () => this.showSelect(),
      }),
    );
  }

  private nextOf(id: string): (() => void) | null {
    const next = stageIds[stageIds.indexOf(id) + 1];
    return next ? () => this.showStage(next) : null;
  }

  private showPlay(id: string): void {
    this.clear(`stage=${id}`);
    this.canvas.style.visibility = '';
    this.play = new PlayScreen(loadStage(id), this.pipeline, this.atlas, this.canvas, this.ui, {
      restart: () => this.showPlay(id),
      next: this.nextOf(id),
      stages: () => this.showSelect(),
      settings: () => this.showSettings(),
      debrief: (s) => this.showDebrief(id, s),
      cleared: (stars, score) => {
        const next = stageIds[stageIds.indexOf(id) + 1];
        const closed = !!next && !isOpen(stageIds, next, progress);
        record(id, stars, score);
        if (closed) this.fresh = next;
      },
    });
    // 개발용: 브라우저 콘솔과 자동 확인에서 상태를 본다.
    if (import.meta.env.DEV) (window as unknown as { overvolt: PlayScreen }).overvolt = this.play;
  }

  private showDebrief(id: string, played: GameSession): void {
    this.clear(`stage=${id}`);
    this.canvas.style.visibility = '';
    this.debrief = new DebriefScreen(loadStage(id), played, this.pipeline, this.atlas, this.ui, {
      next: this.nextOf(id),
      stages: () => this.showSelect(),
    });
  }
}
