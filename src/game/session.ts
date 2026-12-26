import { Circuit, DT, WireFlow, type SimEvent, type WireFlowResult } from '../sim';
import { ArcadeRules, type ArcadeEvent } from './arcade/arcadeRules';
import type { BossDef } from './arcade/boss';
import type { ArcadeConfig } from './arcade/config';
import type { BoardResult, BoardState, Rejection } from './board';
import { Ink } from './board';
import type { Command, LoggedCommand } from './commands';
import type { HandRules } from './hands';
import { Rng } from './rng';
import { stageBoard, type StageDef } from './stage';
import { StageRules, type StageEvent } from './stageRules';
import { TICK_HZ } from './ticker';

export type GameEvent =
  | { tick: number; type: 'sim'; event: SimEvent }
  | { tick: number; type: 'rejected'; cmd: Command; reason: Rejection }
  | { tick: number; type: 'stage'; event: StageEvent }
  | { tick: number; type: 'arcade'; event: ArcadeEvent };

/** sandbox = 소자를 마음대로 놓는 검증·디버그 모드, stage = 컨베이어·게이지·목표 규칙, arcade = 끝없는 주문 */
export type GameMode = 'sandbox' | 'stage' | 'arcade';

export interface SessionOptions {
  seed: number;
  /** 시뮬레이션 배속(spec 2.2). 틱마다 1/60초 × 배속만큼 회로 시간을 진행한다. */
  simSpeed?: number;
  /** 기본 stage */
  mode?: GameMode;
  /** arcade 모드의 수치 */
  arcade?: ArcadeConfig;
  /** 검토용: 아케이드를 이 레벨부터 */
  level?: number;
  /** 아케이드 규칙으로 하는 챕터 보스 */
  boss?: BossDef;
}

/** 아케이드의 빈 판. 세션이 받는 스테이지 모양에 맞춘다 */
export function arcadeStage(c: ArcadeConfig, id = 'arcade'): StageDef {
  return {
    id,
    chapter: 0,
    title: 'arcade',
    board: { ...c.board, blocked: [] },
    fixed: [],
    conveyor: { items: [], interval: 1, fuse: 1, loop: false },
    objectives: [],
    hold: 1,
    ink: { max: c.ink.max, regen: c.ink.regen },
    par: { time: 1, parts: 0, wires: 0 },
  };
}

/**
 * 게임 한 판의 상태와 진행(결정적).
 * - 60 Hz 틱마다: 대기 중인 입력 적용 → 보드가 바뀌었으면 넷리스트 재구성 → 회로 스텝 → 잉크 충전.
 * - 같은 스테이지 + 같은 시드 + 같은 입력 기록 → 같은 결과(digest)다.
 * - 화면은 이 객체를 읽기만 한다. 실제 시각·Math.random을 쓰지 않는다(lint로 강제).
 */
export class GameSession {
  tick = 0;
  readonly rng: Rng;
  readonly board: BoardState;
  readonly ink: Ink;
  readonly circuit: Circuit;
  readonly simSpeed: number;
  readonly mode: GameMode;
  /** 스테이지 규칙(다른 모드에서는 null) */
  readonly rules: StageRules | null;
  /** 아케이드 규칙(다른 모드에서는 null) */
  readonly arcade: ArcadeRules | null;
  readonly log: LoggedCommand[] = [];
  private pending: Command[] = [];
  private events: GameEvent[] = [];
  private boardVersion = -1;
  private simSteps = 0;
  private flow: WireFlow | null = null;
  private flowResult: WireFlowResult | null = null;

  constructor(
    readonly stage: StageDef,
    opts: SessionOptions,
  ) {
    this.rng = new Rng(opts.seed);
    this.simSpeed = opts.simSpeed ?? 1;
    this.mode = opts.mode ?? 'stage';
    this.rules = this.mode === 'stage' ? new StageRules(stage) : null;
    this.board = stageBoard(stage);
    this.ink = new Ink(stage.ink.max, stage.ink.regen);
    this.arcade =
      this.mode === 'arcade' && opts.arcade
        ? new ArcadeRules(opts.arcade, this.rng, this.board, this.ink, opts.level, opts.boss)
        : null;
    this.circuit = new Circuit(this.board.toSpec());
    this.boardVersion = this.board.version;
  }

  /** 벨트와 손의 규칙. 스테이지와 아케이드가 함께 갖는다 */
  get hands(): HandRules<unknown> | null {
    return this.rules ?? this.arcade;
  }

  /** 입력을 받는다. 다음 advance()에서 받은 순서대로 적용된다. */
  input(cmd: Command): void {
    this.pending.push(cmd);
  }

  /** 지난 호출 이후 생긴 이벤트 */
  drainEvents(): GameEvent[] {
    const e = this.events;
    this.events = [];
    return e;
  }

  /** 한 틱 진행 */
  advance(): void {
    if (this.finished) {
      // 끝난 뒤 들어온 입력은 버린다(기록하지 않음). 틱만 센다.
      this.pending = [];
      this.tick++;
      return;
    }
    this.arcade?.prepare(this.tick, this.circuit);
    const cmds = this.pending;
    this.pending = [];
    for (const cmd of cmds) {
      this.log.push({ tick: this.tick, cmd });
      const r = this.apply(cmd);
      if (!r.ok) this.events.push({ tick: this.tick, type: 'rejected', cmd, reason: r.reason });
    }
    if (this.board.version !== this.boardVersion) {
      this.circuit.setBoard(this.board.toSpec());
      this.boardVersion = this.board.version;
      this.flow = null;
    }
    // 틱 n까지의 총 스텝 = floor(n × 1000 × 배속 / 60): 누적 오차 없이 정수로 맞춘다.
    this.tick++;
    const target = Math.floor((this.tick * this.simSpeed) / (TICK_HZ * DT) + 1e-9);
    for (; this.simSteps < target; this.simSteps++) this.circuit.step(DT);
    for (const event of this.circuit.drainEvents()) {
      this.events.push({ tick: this.tick, type: 'sim', event });
      this.hands?.onSimEvent(event, this.tick);
    }
    this.ink.tick(1 / TICK_HZ);
    if (this.rules) {
      this.rules.tick(this.circuit, this.board, this.tick);
      for (const event of this.rules.drain()) {
        this.events.push({ tick: this.tick, type: 'stage', event });
      }
    }
    this.flowResult = null;
    if (this.arcade) {
      this.arcade.tick(this.circuit, () => this.wireFlow());
      for (const event of this.arcade.drain()) {
        this.events.push({ tick: this.tick, type: 'arcade', event });
      }
    }
  }

  /** ticks 틱 진행 */
  run(ticks: number): void {
    for (let i = 0; i < ticks; i++) this.advance();
  }

  /** 판이 끝났는가(클리어·오버). 끝나면 회로와 시간이 멈춘다. */
  get finished(): boolean {
    return !!this.hands && this.hands.status !== 'playing';
  }

  private apply(cmd: Command): BoardResult<unknown> {
    const handled = this.rules
      ? this.rules.apply(cmd, this.board, this.circuit)
      : this.arcade?.apply(cmd);
    if (handled) {
      if (handled.ok && cmd.type === 'put') this.flow = null;
      return handled;
    }
    const b = this.board;
    switch (cmd.type) {
      case 'wire': {
        const r = b.drawSegment(cmd.from, cmd.to, this.ink.available);
        if (r.ok) this.ink.spend(r.value);
        return r;
      }
      case 'unwire': {
        const r = b.eraseSegment(cmd.from, cmd.to);
        if (r.ok) this.ink.give(r.value);
        return r;
      }
      case 'erase': {
        const r = b.eraseCell(cmd.cell[0], cmd.cell[1]);
        if (r.ok) this.ink.give(r.value * this.ink.refund);
        return r;
      }
      case 'place':
        return b.place(cmd.part);
      case 'remove':
        return b.remove(cmd.id);
      case 'move':
        return b.move(cmd.id, cmd.cell[0], cmd.cell[1], cmd.orient);
      case 'toggle':
        return b.toggleSwitch(cmd.id);
      case 'discharge': {
        const part = b.part(cmd.id);
        if (!part) return { ok: false, reason: 'not_found' };
        if (part.spec.kind !== 'capacitor') return { ok: false, reason: 'wrong_kind' };
        this.circuit.discharge(cmd.id);
        return { ok: true, value: undefined };
      }
      case 'rheostat':
        return b.setRheostat(cmd.id, cmd.ohms);
      default:
        // pick·rotate·put·discard·answer는 스테이지 규칙에서만
        return { ok: false, reason: 'not_allowed' };
    }
  }

  /** 도선 구간별 전류(전자 입자, 도선 발광, 클리어 범위). 틱마다 한 번만 계산된다. */
  wireFlow(): WireFlowResult {
    if (!this.flow) this.flow = new WireFlow(this.circuit.boardSpec);
    if (!this.flowResult) this.flowResult = this.flow.compute(this.circuit);
    return this.flowResult;
  }

  /** 상태 요약 해시(리플레이 검증용). 같은 입력이면 같은 값이어야 한다. */
  digest(): string {
    const els = this.circuit.elements.map((e) => {
      const extra = 'heat' in e ? e.heat : 'charged' in e ? e.charged : 'drawn' in e ? e.drawn : 0;
      return [e.id, e.failed, e.current, extra];
    });
    const state = {
      tick: this.tick,
      rng: this.rng.state,
      ink: this.ink.value,
      board: this.board.toSpec(),
      v: [...this.circuit.nodeV],
      els,
      rules: (this.rules ?? this.arcade)?.snapshot() ?? null,
    };
    return fnv1a(JSON.stringify(state));
  }
}

/** 기록된 입력으로 한 판을 다시 돌린다. */
export function replay(
  stage: StageDef,
  opts: SessionOptions,
  log: readonly LoggedCommand[],
  ticks: number,
): GameSession {
  const s = new GameSession(stage, opts);
  let i = 0;
  while (s.tick < ticks) {
    while (i < log.length && log[i]!.tick === s.tick) s.input(log[i++]!.cmd);
    s.advance();
  }
  return s;
}

function fnv1a(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}
