import { Emitter, EmitterDedupe, type EventListenerId, type EventName } from 'eventti';

import type { UnionToIntersection } from './types.js';

export type Phase = EventName;

export type FrameCallbackId = EventListenerId;

export type FrameCallback = (...args: any) => void;

export type TickerDedupe = EmitterDedupe;

export interface TickerOptions<P extends Phase = Phase> {
  /**
   * Tikki keeps this array by reference. Treat it as readonly and assign
   * `ticker.phases` to change the active phases.
   */
  phases?: readonly P[];
  dedupe?: TickerDedupe;
  getId?: (frameCallback: FrameCallback) => FrameCallbackId;
}

export const TickerDedupe = EmitterDedupe;

export class Ticker<P extends Phase = Phase, FC extends FrameCallback = FrameCallback> {
  protected _phases: readonly P[];
  protected _queue: FC[][];
  protected _queueLengths: number[] = [];
  protected _emitter: Emitter<Record<P, FC>>;
  protected _getListeners: (phase: P) => FC[] | null;

  constructor(options: TickerOptions<P> = {}) {
    const { phases = [], dedupe, getId } = options;

    this._phases = phases;
    this._emitter = new Emitter({ getId, dedupe });
    this._queue = [];

    // Bind the tick method to the instance.
    this.tick = this.tick.bind(this);

    // Reuse Eventti's cached listener arrays across ticks.
    this._getListeners = this._emitter['_getListeners'].bind(this._emitter) as (
      phase: P,
    ) => FC[] | null;
  }

  /**
   * Assign `ticker.phases` to change the active phases or their order.
   * You can reuse an existing array. In-place changes are unsupported.
   */
  get phases(): readonly P[] {
    return this._phases;
  }

  set phases(phases: readonly P[]) {
    this._phases = phases;
  }

  get dedupe() {
    return this._emitter.dedupe;
  }

  set dedupe(dedupe: TickerDedupe) {
    this._emitter.dedupe = dedupe;
  }

  get getId() {
    return this._emitter.getId;
  }

  set getId(getId: (frameCallback: FrameCallback) => FrameCallbackId) {
    this._emitter.getId = getId;
  }

  tick(...args: Parameters<FC>): void {
    this._assertEmptyQueue();
    this._fillQueue();
    this._processQueue(...args);
  }

  on(
    phase: P,
    frameCallback: UnionToIntersection<FC>,
    frameCallbackId?: FrameCallbackId,
  ): FrameCallbackId {
    return this._emitter.on(phase, frameCallback as FC, frameCallbackId);
  }

  once(
    phase: P,
    frameCallback: UnionToIntersection<FC>,
    frameCallbackId?: FrameCallbackId,
  ): FrameCallbackId {
    return this._emitter.once(phase, frameCallback as FC, frameCallbackId);
  }

  off(phase?: P): void;
  off(phase: P, frameCallbackId?: FrameCallbackId): void;
  off(phase?: P, frameCallbackId?: FrameCallbackId): void {
    // Eventti treats a missing phase as a request to clear everything.
    if (phase === undefined && frameCallbackId !== undefined) return;
    return this._emitter.off(phase, frameCallbackId);
  }

  count(phase?: P): number {
    return this._emitter.listenerCount(phase);
  }

  protected _assertEmptyQueue() {
    if (this._queue.length) {
      throw new Error(`Ticker: Can't tick before the previous tick has finished!`);
    }
  }

  protected _fillQueue() {
    const queue = this._queue;
    const phases = this._phases;
    const getListeners = this._getListeners;

    let i = 0;
    let phasesLength = phases.length;
    let batch: ReturnType<typeof getListeners>;

    for (; i < phasesLength; i++) {
      batch = getListeners(phases[i]);
      if (batch) {
        // Eventti can append to a cached array while an earlier phase runs.
        this._queueLengths[queue.length] = batch.length;
        queue.push(batch);
      }
    }
    return queue;
  }

  protected _processQueue(...args: Parameters<FC>) {
    const queue = this._queue;
    const queueLength = queue.length;
    if (!queueLength) return;

    const lengths = this._queueLengths;
    let i = 0;
    let j = 0;
    let batch: FC[];
    let batchLength: number;

    for (; i < queueLength; i++) {
      batch = queue[i];
      j = 0;
      batchLength = lengths[i];
      for (; j < batchLength; j++) {
        batch[j](...args);
      }
    }

    queue.length = 0;
  }
}
