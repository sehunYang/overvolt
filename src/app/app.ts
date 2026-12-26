import arcadeJson from '../../content/arcade.json';
import { parseStage, type BossDef, type GameSession, type StageDef } from '../game';
import { stageText } from '../i18n/stages';
import { DebriefScreen } from '../play/debriefScreen';
import { ArcadeScreen } from '../play/arcadeScreen';
import type { BoardScreen } from '../play/boardScreen';
import { PlayScreen } from '../play/playScreen';
import type { Atlas } from '../render/atlas';
import type { Pipeline } from '../render/pipeline';
import { bossCard } from '../ui/bossCard';
import { hasLesson, howCard } from '../ui/howCard';
import { arcadeLobby } from '../ui/arcadeLobby';
import { conceptCard } from '../ui/conceptCard';
import { mainMenu } from '../ui/menu';
import { settingsPanel } from '../ui/settingsPanel';
import { stageSelect } from '../ui/stageSelect';
import { phoneQuery, startFullscreen, toggleFullscreen } from './device';
import { arcadeBest, isOpen, progress, record, recordArcade, sortStages } from './progress';

const stageFiles = import.meta.glob<unknown>('../../content/stages/*.json', {
  import: 'default',
  eager: true,
});
const bossFiles = import.meta.glob<BossDef>('../../content/boss/*.json', {
  import: 'default',
  eager: true,
});
const named = <T>(files: Record<string, T>) =>
  new Map(
    Object.entries(files).map(([p, v]) => [p.slice(p.lastIndexOf('/') + 1, -'.json'.length), v]),
  );
const bosses = named(bossFiles);
/** 1-1 … 1-10, 1-B, 2-1 … 순서(챕터의 끝이 보스) */
const stageIds = sortStages([...named(stageFiles).keys(), ...bosses.keys()]);

function loadStage(id: string): StageDef {
  return parseStage(stageFiles[`../../content/stages/${id}.json`]);
}

/** 화면 오가기: 메뉴 → 스테이지 선택 → 개념 카드 → 플레이 → 결과 → 해설 → 다음 (spec 3.1) */
export class App {
  private play: BoardScreen | null = null;
  private debrief: DebriefScreen | null = null;
  private last: string | null = null;
  private fresh: string | null = null;
  /** 검토용: 주소에 ?open=all이면 모든 스테이지가 열린다 */
  private readonly all: boolean;
  /** 검토용: ?arcade=1&level=6이면 그 레벨부터. 기록은 남기지 않는다 */
  private readonly trial: number;

  constructor(
    readonly canvas: HTMLCanvasElement,
    readonly ui: HTMLElement,
    readonly pipeline: Pipeline,
    readonly atlas: Atlas,
  ) {
    window.addEventListener('keydown', (e) => {
      if (e.code === 'KeyF' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey)
        toggleFullscreen();
    });
    const q = new URLSearchParams(location.search);
    this.all = q.get('open') === 'all';
    const id = q.get('stage');
    this.trial = Math.max(1, Math.floor(Number(q.get('level')) || 1));
    if (q.has('arcade')) this.showLobby();
    else if (id && stageIds.includes(id)) this.showStage(id);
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
        arcade: () => this.showLobby(),
        settings: () => this.showSettings(),
      }),
    );
  }

  private get arcadeQuery(): string {
    return this.trial > 1 ? `arcade=1&level=${this.trial}` : 'arcade=1';
  }

  /** 아케이드 그림은 여기서 읽기 시작한다 */
  private showLobby(): void {
    this.clear(this.arcadeQuery);
    const art = this.atlas.extend('arcade');
    art.catch(() => undefined);
    this.ui.append(
      arcadeLobby(arcadeBest(), {
        start: () => {
          startFullscreen();
          void art.then(() => this.showArcade());
        },
        back: () => this.showMenu(),
      }),
    );
  }

  private showArcade(): void {
    this.clear(this.arcadeQuery);
    this.canvas.style.visibility = '';
    const seed = crypto.getRandomValues(new Uint32Array(1))[0]!;
    this.play = new ArcadeScreen(arcadeJson, { seed, level: this.trial }, this, {
      restart: () => this.showArcade(),
      leave: () => this.showMenu(),
      settings: () => this.showSettings(),
      finished: (score, level) => (this.trial > 1 ? null : recordArcade(score, level)),
    });
    this.expose();
  }

  /** 개발용: 브라우저 콘솔과 자동 확인에서 상태를 본다 */
  private expose(): void {
    if (import.meta.env.DEV) {
      (window as unknown as { overvolt: BoardScreen | null }).overvolt = this.play;
    }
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
    const boss = bosses.get(id);
    if (boss) {
      this.ui.append(
        bossCard(id, boss, {
          start: () => {
            startFullscreen();
            this.showBoss(id, boss);
          },
          back: () => this.showSelect(),
        }),
      );
      return;
    }
    const concept = stageText[id]?.concept;
    if (!concept) {
      this.showPlay(id);
      return;
    }
    const first = !progress.has(id);
    this.ui.append(
      conceptCard(id, concept, first, {
        start: () => {
          startFullscreen();
          if (first && hasLesson(id)) this.showHow(id);
          else this.showPlay(id);
        },
        back: () => this.showSelect(),
        how: hasLesson(id) ? () => this.showHow(id) : null,
      }),
    );
  }

  /** 조작 안내. 처음 하는 스테이지에서는 개념 카드 다음에 저절로 나온다 */
  private showHow(id: string): void {
    this.clear(`stage=${id}`);
    this.ui.append(
      howCard(id, {
        start: () => {
          startFullscreen();
          this.showPlay(id);
        },
        back: () => this.showStage(id),
      }),
    );
  }

  private showBoss(id: string, def: BossDef): void {
    void this.atlas.extend('arcade').then(() => {
      this.clear(`stage=${id}`);
      this.canvas.style.visibility = '';
      const seed = crypto.getRandomValues(new Uint32Array(1))[0]!;
      const won = (stars: number, score: number) => this.finish(id, stars, score);
      this.play = new ArcadeScreen(
        arcadeJson,
        { seed, boss: { id, def, won, next: this.nextOf(id) } },
        this,
        {
          restart: () => this.showBoss(id, def),
          leave: () => this.showSelect(),
          settings: () => this.showSettings(),
          finished: () => null,
        },
      );
      this.expose();
    });
  }

  /** 별과 점수를 남기고, 새로 열린 스테이지를 기억한다 */
  private finish(id: string, stars: number, score: number): void {
    const next = stageIds[stageIds.indexOf(id) + 1];
    const closed = !!next && !isOpen(stageIds, next, progress);
    record(id, stars, score);
    if (closed) this.fresh = next;
  }

  private nextOf(id: string): (() => void) | null {
    const next = stageIds[stageIds.indexOf(id) + 1];
    return next ? () => this.showStage(next) : null;
  }

  private showPlay(id: string): void {
    this.clear(`stage=${id}`);
    this.canvas.style.visibility = '';
    this.play = new PlayScreen(loadStage(id), this, {
      restart: () => this.showPlay(id),
      next: this.nextOf(id),
      leave: () => this.showSelect(),
      settings: () => this.showSettings(),
      debrief: (s) => this.showDebrief(id, s),
      cleared: (stars, score) => this.finish(id, stars, score),
    });
    this.expose();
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
