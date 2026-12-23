import { ko } from '../i18n/ko';
import { el, playStrip, px, strip } from './dom';

export type Tool = 'wire' | 'erase';
type Kind = Tool | 'rotate' | 'pause';

const ART = { w: 52, h: 52 };

/** 쇠판 터치 버튼(40×40 도트 + 둘레 6도트, 1도트 = 3 px) */
class TouchButton {
  readonly root: HTMLButtonElement;
  private readonly art: HTMLElement;
  private readonly label = el('span');
  private on = false;

  constructor(
    private readonly kind: Kind,
    label: string,
    private readonly scale: number,
    onPress: () => void,
  ) {
    this.art = strip(`touch_idle_${kind}`, { ...ART, n: 1, fps: 1, scale });
    this.root = el('button', { class: `touch touch-${kind}` }, this.art);
    if (kind !== 'pause') this.root.append(this.label);
    this.name(label);
    this.root.type = 'button';
    this.root.tabIndex = -1;
    // 다른 손가락이 판을 누르고 있어도 바로 듣게 click 대신 pointerdown을 쓴다.
    this.root.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      playStrip(this.art, `touch_press_${this.kind}`, { ...ART, n: 6, fps: 18, scale })
        .finished.then(() => this.rest())
        .catch(() => undefined);
      onPress();
    });
  }

  name(label: string): void {
    this.label.textContent = label;
    this.root.setAttribute('aria-label', label);
  }

  light(on: boolean): void {
    if (this.on === on) return;
    this.on = on;
    this.root.setAttribute('aria-pressed', String(on));
    this.rest();
  }

  private rest(): void {
    const { kind, scale, on } = this;
    playStrip(this.art, `touch_${on ? 'on' : 'idle'}_${kind}`, {
      ...ART,
      n: on ? 8 : 1,
      fps: 10,
      scale,
      loop: on,
    });
  }
}

/** 휴대폰의 버튼과 잉크 통. 자주 쓰는 버튼은 오른손 엄지가 닿는 오른쪽 아래에 둔다(spec 7). */
export class TouchPad {
  readonly root = el('div', { class: 'touch-pad' });
  tool: Tool = 'wire';
  private readonly wire: TouchButton;
  private readonly erase: TouchButton;
  private readonly rotate: TouchButton;
  private readonly hint = el('p', { class: 'touch-hint' });
  private readonly tube = el('div', { class: 'strip' });
  private readonly fill = el('i');
  private readonly count = el('b');
  private units = -1;
  private orient: 'h' | 'v' = 'h';

  constructor(on: { rotate: () => void; pause: () => void }) {
    const t = ko.touch;
    this.wire = new TouchButton('wire', t.wire, 3, () => this.pick('wire'));
    this.erase = new TouchButton('erase', t.erase, 3, () => this.pick('erase'));
    this.rotate = new TouchButton('rotate', t.rotate.h, 3.9, on.rotate);
    const pause = new TouchButton('pause', t.pause, 2.75, on.pause);
    this.tube.append(this.fill);
    this.root.append(
      this.wire.root,
      this.erase.root,
      this.rotate.root,
      pause.root,
      this.hint,
      el('div', { class: 'touch-ink' }, el('span', { text: t.ink }), this.tube, this.count),
    );
    this.pick('wire');
  }

  private pick(tool: Tool): void {
    this.tool = tool;
    this.wire.light(tool === 'wire');
    this.erase.light(tool === 'erase');
  }

  /** say: 안내 문구. null이면 그 자리에 든 소자가 보인다 */
  /** 오른쪽 위 안내 자리를 다른 것(3지선다)이 쓴다 */
  quiet = false;

  update(
    ink: { value: number; max: number },
    say: Tool | 'confirm' | null,
    orient: 'h' | 'v',
  ): void {
    if (orient !== this.orient) {
      this.orient = orient;
      this.rotate.name(ko.touch.rotate[orient]);
    }
    const hint = say && (!this.quiet || say === 'confirm') ? ko.touch.hint[say] : '';
    if (this.hint.textContent !== hint) this.hint.textContent = hint;
    const units = Math.floor(ink.value + 1e-9);
    if (units === this.units) return;
    const empty = units < 1;
    if (this.units < 0 || empty !== this.units < 1) {
      const o = { w: 35, h: 92, scale: 4, loop: true };
      if (empty) playStrip(this.tube, 'ink_empty', { ...o, n: 10, fps: 10 });
      else playStrip(this.tube, 'ink_draw', { ...o, n: 8, fps: 10 }).pause();
    }
    this.units = units;
    // 창: 도트 32~71, 20칸
    this.fill.style.height = px(Math.ceil((units / ink.max) * 20) * 8);
    this.fill.classList.toggle('low', units <= 3);
    this.count.textContent = `${units} / ${ink.max}`;
  }
}
