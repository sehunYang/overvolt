import type { GameSession } from '../game';
import { ko } from '../i18n/ko';
import { button, el, metal, playStrip, px, strip } from './dom';
import { keyNav } from './nav';

export type FailCause = keyof typeof ko.over.hint;

const row = (label: string, value: string, dim = false) =>
  el(
    'div',
    { class: `row${dim ? ' dim' : ''}` },
    el('span', { text: label }),
    el('b', { text: value }),
  );

const num = (n: number) => n.toLocaleString('ko-KR').replace('-', '−');

/** 스테이지 클리어 띠 */
export function clearBanner(stageId: string): HTMLElement {
  const root = el('div', { class: 'banner' });
  const art = strip('banner_drop', { w: 256, h: 169, n: 16, fps: 14, scale: 3 });
  const text = el(
    'div',
    { class: 'banner-text' },
    metal('no', `STAGE ${stageId}`),
    metal('word', 'CLEAR', 'charged'),
  );
  root.append(art, text);
  window.setTimeout(() => {
    playStrip(art, 'banner_hot', { w: 256, h: 169, n: 8, fps: 8, scale: 3, loop: true });
  }, 1200);
  return root;
}

/** 스테이지 클리어 결과 */
export function clearResult(
  s: GameSession,
  on: { again: () => void; debrief: () => void; stages: () => void; next: (() => void) | null },
): HTMLElement {
  const t = ko.result;
  const { score, stars, clearTime } = s.rules!.result!;
  const { par, objectives, id } = s.stage;
  const gauge = Math.round(s.rules!.gauge * 100);
  const slots = [0, 1, 2].map((i) =>
    i < stars
      ? strip('star_earn', { w: 180, h: 177, n: 16, fps: 14, scale: 1.5, delay: 300 + i * 450 })
      : el('div', { class: 'star-off' }),
  );
  const conditions = [
    t.clear,
    t.inTime(Math.ceil(clearTime), par.time),
    gauge > 30 ? `${t.gauge} ${t.gaugeNow(gauge)}` : t.gauge,
  ];
  const root = el(
    'div',
    { class: 'overlay' },
    el(
      'section',
      { class: 'panel result' },
      metal('title', 'STAGE CLEAR', 'charged'),
      metal('sub', t.stage(id)),
      el(
        'div',
        { class: 'stars' },
        ...slots.map((slot, i) =>
          el(
            'div',
            { class: 'star' },
            slot,
            el('p', { class: i < stars ? 'on' : '', text: conditions[i]! }),
          ),
        ),
      ),
      row(t.objectives(objectives.length), num(score.objectives)),
      row(
        t.time(Math.max(0, Number((par.time - clearTime).toFixed(1)))),
        num(score.time),
        !score.time,
      ),
      row(t.gaugeScore(gauge), num(score.gauge), !score.gauge),
      row(t.parts(par.parts), num(score.parts), !score.parts),
      score.special ? row(t.special, num(score.special)) : null,
      row(t.discards(s.rules!.discards), num(score.discards), true),
      el(
        'div',
        { class: 'total' },
        metal('label', t.total),
        metal('sum', num(score.total), 'charged'),
      ),
      el(
        'div',
        { class: 'buttons' },
        button(t.again, on.again),
        button(t.debrief, on.debrief),
        on.next ? button(t.next, on.next, true) : button(ko.pause.stages, on.stages, true),
      ),
    ),
  );
  keyNav(root, on.stages);
  return root;
}

export function overResult(
  s: GameSession,
  counts: Record<'fuse' | 'burnout' | 'short' | 'answer', number>,
  cause: FailCause,
  on: { again: () => void; stages: () => void },
): HTMLElement {
  const t = ko.over;
  const lines = (['fuse', 'burnout', 'short', 'answer'] as const)
    .filter((k) => counts[k] > 0)
    .map((k) => row(t[k], t.times(counts[k])));
  const root = el(
    'div',
    { class: 'overlay dark' },
    el(
      'section',
      { class: 'panel result over' },
      metal('title', 'OVERLOAD'),
      metal('sub', ko.result.stage(s.stage.id)),
      el('p', { class: 'hint', text: t.hint[cause] }),
      ...lines,
      row(t.discards, t.times(s.rules!.discards), !s.rules!.discards),
      el(
        'div',
        { class: 'buttons' },
        button(ko.result.again, on.again, true),
        button(ko.pause.stages, on.stages),
      ),
    ),
  );
  keyNav(root, on.stages);
  return root;
}

const PAUSE = { w: 240, h: 304, scale: 2 };

/** 멈춤 = 주 차단기를 내림 */
export class PauseMenu {
  readonly root = el('div', { class: 'overlay pause' });
  private readonly art = el('div', { class: 'strip' });
  private readonly box: HTMLElement;
  private closing = false;

  constructor(
    private readonly on: {
      resume: () => void;
      restart: () => void;
      settings: () => void;
      stages: () => void;
    },
  ) {
    const t = ko.pause;
    this.box = el(
      'div',
      { class: 'pause-box', style: { width: px(400), height: px(608) } },
      this.art,
      metal('name', t.title),
      el(
        'div',
        { class: 'menu' },
        button(t.resume, () => this.close(), true),
        button(t.restart, on.restart),
        button(t.settings, on.settings),
        button(t.stages, on.stages),
      ),
    );
    this.root.append(this.box);
    keyNav(this.root);
    const pull = playStrip(this.art, 'pause_in', { ...PAUSE, n: 12, fps: 14, delay: 260 });
    this.box.animate([{ transform: 'translateY(-900px)' }, { transform: 'none' }], {
      duration: 260,
      easing: 'cubic-bezier(.5,0,.9,.6)',
    });
    void pull.finished
      .then(() => {
        if (!this.closing)
          playStrip(this.art, 'pause_idle', { ...PAUSE, n: 16, fps: 8, loop: true });
      })
      .catch(() => undefined);
  }

  close(): void {
    if (this.closing) return;
    this.closing = true;
    void playStrip(this.art, 'pause_out', { ...PAUSE, n: 9, fps: 16 }).finished.then(async () => {
      await this.box.animate([{ transform: 'none' }, { transform: 'translateY(-900px)' }], {
        duration: 220,
        easing: 'ease-in',
        fill: 'forwards',
      }).finished;
      this.root.remove();
      this.on.resume();
    });
  }
}
