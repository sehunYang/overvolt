import type { BossResult, GameSession } from '../game';
import { ko } from '../i18n/ko';
import { button, el, metal, playStrip, preload, px, strip } from './dom';
import { clock } from './format';
import { keyNav } from './nav';
import { pixelText } from './pixelText';

export type FailCause = keyof typeof ko.over.hint;

export const row = (label: string, value: string, dim = false) =>
  el(
    'div',
    { class: `row${dim ? ' dim' : ''}` },
    el('span', { text: label }),
    el('b', { text: value }),
  );

export const num = (n: number) => n.toLocaleString('ko-KR').replace('-', '−');

/** 끝날 때 갑자기 뜨는 그림을 플레이하는 동안 미리 불러 둔다 */
export const preloadResults = () =>
  preload(
    'banner_drop',
    'banner_hot',
    'star_earn',
    'star_off',
    'ui_panel',
    'btn_menu',
    'btn_menu_on',
  );

/** 스테이지 클리어 띠 */
export function clearBanner(stageId: string): HTMLElement {
  const root = el('div', { class: 'banner' });
  const art = strip('banner_drop', { w: 256, h: 169, n: 16, fps: 14, scale: 3 });
  const text = el(
    'div',
    { class: 'banner-text' },
    pixelText('no', `STAGE ${stageId}`, { size: 44, dot: 2 }),
    pixelText('word', 'CLEAR', { size: 84, dot: 3, tone: 'charged', gap: 0.06 }),
  );
  // 반짝이는 그림은 내려온 판 위에 겹친다. 바꿔 끼우면 새 그림을 그리는 사이 판이 사라져 보인다.
  const hot = strip('banner_hot', { w: 256, h: 169, n: 8, fps: 8, scale: 3, loop: true });
  hot.classList.add('banner-hot');
  root.append(art, hot, text);
  return root;
}

/** 별 셋과 저마다의 조건 */
function starRow(stars: number, conditions: string[]): HTMLElement {
  const slots = [0, 1, 2].map((i) =>
    i < stars
      ? strip('star_earn', { w: 180, h: 177, n: 16, fps: 14, scale: 1.5, delay: 300 + i * 450 })
      : el('div', { class: 'star-off' }),
  );
  return el(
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
  );
}

/** 보스를 깬 결과 */
export function bossResult(
  s: GameSession,
  r: BossResult,
  on: { again: () => void; stages: () => void; next: (() => void) | null },
): HTMLElement {
  const t = ko.result;
  const a = s.arcade!;
  const gauge = Math.round(a.gauge * 100);
  const root = el(
    'div',
    { class: 'overlay' },
    el(
      'section',
      { class: 'panel result' },
      pixelText('title', 'STAGE CLEAR', { size: 68, dot: 2, tone: 'charged' }),
      metal('sub', ko.boss.name),
      starRow(r.stars, [
        t.clear,
        t.inTime(Math.ceil(r.time), a.boss!.par),
        gauge > 30 ? `${t.gauge} ${t.gaugeNow(gauge)}` : t.gauge,
      ]),
      row(ko.boss.circuits(a.clears), num(r.circuits)),
      row(t.time(Math.max(0, Math.round(a.boss!.par - r.time))), num(r.timeBonus), !r.timeBonus),
      row(t.gaugeScore(gauge), num(r.gaugeBonus), !r.gaugeBonus),
      el('div', { class: 'total' }, metal('label', t.total), metal('sum', num(r.total), 'charged')),
      el(
        'div',
        { class: 'buttons' },
        button(t.again, on.again, !on.next),
        button(ko.pause.stages, on.stages),
        on.next ? button(t.next, on.next, true) : null,
      ),
    ),
  );
  keyNav(root, on.stages);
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
      pixelText('title', 'STAGE CLEAR', { size: 68, dot: 2, tone: 'charged' }),
      metal('sub', t.stage(id)),
      starRow(stars, conditions),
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
      pixelText('title', 'OVERLOAD', { size: 68, dot: 2, tone: 'hot' }),
      metal('sub', s.arcade ? ko.boss.name : ko.result.stage(s.stage.id)),
      el('p', { class: 'hint', text: t.hint[cause] }),
      ...lines,
      s.rules ? row(t.discards, t.times(s.rules.discards), !s.rules.discards) : null,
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

/** 아케이드가 끝난 뒤의 결과. isBest가 null이면 기록하지 않는 판 */
export function arcadeResult(
  s: GameSession,
  isBest: boolean | null,
  on: { again: () => void; leave: () => void },
): HTMLElement {
  const t = ko.arcade;
  const a = s.arcade!;
  const sub = isBest === null ? t.trial : isBest ? t.newBest : t.title;
  const root = el(
    'div',
    { class: 'overlay dark' },
    el(
      'section',
      { class: 'panel result over' },
      pixelText('title', 'OVERLOAD', { size: 68, dot: 2, tone: 'hot' }),
      metal('sub', sub, isBest ? 'charged' : 'metal'),
      el('p', { class: 'hint', text: ko.over.hint[a.cause ?? 'fuse'] }),
      row(t.result.level, String(a.level)),
      row(t.result.time, clock(a.seconds)),
      row(t.result.clears, t.result.count(a.clears)),
      row(t.result.combo, `×${a.bestTimes}`),
      row(t.result.biggest, num(a.biggest)),
      el(
        'div',
        { class: 'total' },
        metal('label', t.result.score),
        metal('sum', num(a.score), 'charged'),
      ),
      el(
        'div',
        { class: 'buttons' },
        button(ko.result.again, on.again, true),
        button(t.menu, on.leave),
      ),
    ),
  );
  keyNav(root, on.leave);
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
    leaveLabel: string,
    private readonly on: {
      resume: () => void;
      restart: () => void;
      settings: () => void;
      leave: () => void;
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
        button(leaveLabel, on.leave),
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
