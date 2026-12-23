import type { ObjectiveDef } from '../game';
import { ko } from '../i18n/ko';
import { button, el } from './dom';
import { ohms } from './format';

type Answer = Extract<ObjectiveDef, { kind: 'answer' }>;

/** 3지선다(2-5). 다리가 평형일 때만 보기가 켜진다(D14). 틀린 보기는 꺼 둔다. */
export class AnswerPanel {
  readonly root: HTMLElement;
  private readonly note = el('p');
  private readonly buttons: HTMLButtonElement[];
  private readonly wrong = new Set<number>();
  private picked = -1;

  constructor(
    private readonly o: Answer,
    onPick: (choice: number) => void,
  ) {
    this.buttons = o.choices.map((r, i) =>
      button(ohms(r).replace('Ω', ' Ω'), () => {
        this.picked = i;
        onPick(i);
      }),
    );
    this.root = el(
      'div',
      { class: 'answer' },
      this.note,
      el('div', { class: 'answer-row' }, ...this.buttons),
    );
  }

  /** 고른 답의 결과 */
  result(correct: boolean): void {
    if (!correct) this.wrong.add(this.picked);
  }

  /** hidden: 휴대폰에서 그 자리에 든 소자를 보여 줄 때 */
  update(ready: boolean, done: boolean, hidden: boolean): void {
    this.root.style.visibility = hidden ? 'hidden' : '';
    const text = ready || done ? ko.answer.ask : ko.answer.wait;
    if (this.note.textContent !== text) this.note.textContent = text;
    this.root.classList.toggle('ready', ready && !done);
    this.buttons.forEach((b, i) => {
      const right = done && i === this.o.correct;
      b.classList.toggle('primary', right);
      const off = done ? !right : !ready || this.wrong.has(i);
      if (b.disabled !== off) b.disabled = off;
    });
  }
}
