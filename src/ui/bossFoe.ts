import { ko } from '../i18n/ko';
import { el, playStrip, preload } from './dom';

const FACE = { w: 156, h: 134, scale: 1.5 };

/**
 * 플레이 중의 보스. 주문 칸 아래에서 지켜보다가, 회로를 하나 완성할 때마다 맞고 약해진다.
 * 남은 단계 수가 곧 남은 힘이다.
 */
export class BossFoe {
  readonly root: HTMLElement;
  private readonly art = el('div', { class: 'strip' });
  private readonly pips: HTMLElement[];
  private left: number;

  constructor(
    private readonly chapter: string,
    steps: number,
  ) {
    this.left = steps;
    this.pips = Array.from({ length: steps }, () => el('i', { class: 'on' }));
    this.root = el(
      'div',
      { class: 'boss-foe' },
      el('div', { class: 'boss-view' }, this.art),
      el('div', { class: 'boss-pips' }, ...this.pips),
    );
    this.root.setAttribute('role', 'img');
    for (const k of ['weak', 'hit', 'die']) preload(`boss_${chapter}_${k}`);
    this.rest();
  }

  private rest(): void {
    const weak = this.left <= this.pips.length / 2;
    const name = `boss_${this.chapter}_${weak ? 'weak' : 'face'}`;
    playStrip(this.art, name, { ...FACE, n: 16, fps: weak ? 8 : 9, loop: true });
    this.root.setAttribute('aria-label', ko.boss.power(this.left));
  }

  /** 회로 하나를 완성했다. left = 남은 단계 수 */
  hit(left: number): void {
    this.left = left;
    this.pips.forEach((p, i) => p.classList.toggle('on', i < left));
    playStrip(this.art, `boss_${this.chapter}_hit`, { ...FACE, n: 6, fps: 11 })
      .finished.then(() => this.rest())
      .catch(() => undefined);
  }

  /** 부품이 터져 게이지가 올랐다: 보스가 달아오른다 */
  rage(): void {
    this.root.animate([{ filter: 'brightness(2) saturate(1.6)' }, { filter: 'none' }], {
      duration: 600,
      easing: 'steps(6)',
    });
  }
}

/** 마지막 회로가 끝나면 기계가 폭발하며 멈춘다. 끝나면 스스로 사라진다 */
export async function bossDeath(ui: HTMLElement, chapter: string): Promise<void> {
  const art = el('div', { class: 'strip boss-art' });
  const root = el('div', { class: 'boss-page boss-death' }, art);
  ui.append(root);
  try {
    await playStrip(art, `boss_${chapter}_die`, { w: 480, h: 270, scale: 4, n: 24, fps: 10 })
      .finished;
  } catch {
    // 화면을 떠나면 움직임이 취소된다.
  }
  root.remove();
}
