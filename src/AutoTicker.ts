import {
  Ticker,
  type TickerOptions,
  type Phase,
  type FrameCallback,
  type FrameCallbackId,
} from './Ticker.js';

import { createRequestFrame } from './utils/createRequestFrame.js';

import type { UnionToIntersection } from './types.js';

export type RequestFrame<FC extends FrameCallback = AutoTickerDefaultFrameCallback> = (
  callback: FC,
) => CancelFrame;

export type CancelFrame = () => void;

export type AutoTickerDefaultFrameCallback = (time: number) => void;

export type AutoTickerOptions<
  P extends Phase = Phase,
  FC extends FrameCallback = AutoTickerDefaultFrameCallback,
> = TickerOptions<P> & {
  paused?: boolean;
  onDemand?: boolean;
} & ([FC] extends [AutoTickerDefaultFrameCallback]
    ? { requestFrame?: RequestFrame<FC> }
    : { requestFrame: RequestFrame<FC> });

export class AutoTicker<
  P extends Phase = Phase,
  FC extends FrameCallback = AutoTickerDefaultFrameCallback,
> extends Ticker<P, FC> {
  protected _paused: boolean;
  protected _onDemand: boolean;
  protected _requestFrame: RequestFrame<FC>;
  protected _cancelFrame: CancelFrame | null;
  protected _empty: boolean;

  constructor(
    ...args: [FC] extends [AutoTickerDefaultFrameCallback]
      ? [options?: AutoTickerOptions<P, FC>]
      : [options: AutoTickerOptions<P, FC>]
  );
  constructor(options: Partial<AutoTickerOptions<P, FC>> = {}) {
    const {
      paused = false,
      onDemand = false,
      requestFrame = createRequestFrame(),
      ...tickerOptions
    } = options;

    super(tickerOptions);

    this._paused = paused;
    this._onDemand = onDemand;
    this._requestFrame = requestFrame;
    this._cancelFrame = null;
    this._empty = true;

    // Request the first frame if not paused and not on demand.
    if (!paused && !onDemand) this._request();
  }

  /**
   * Assign `ticker.phases` to change the active phases or their order.
   * Assigning a nonempty array wakes an idle ticker unless paused.
   * In-place changes bypass the setter and are unsupported.
   */
  get phases(): readonly P[] {
    return this._phases;
  }

  set phases(phases: readonly P[]) {
    this._phases = phases;
    if (phases.length) {
      this._empty = false;
      this._request();
    } else {
      this._empty = true;
    }
  }

  get paused() {
    return this._paused;
  }

  set paused(paused: boolean) {
    this._paused = paused;
    paused ? this._cancel() : this._request();
  }

  get onDemand() {
    return this._onDemand;
  }

  set onDemand(onDemand: boolean) {
    this._onDemand = onDemand;
    if (!onDemand) this._request();
  }

  get requestFrame() {
    return this._requestFrame;
  }

  set requestFrame(requestFrame: RequestFrame<FC>) {
    if (this._requestFrame === requestFrame) return;
    this._requestFrame = requestFrame;
    if (this._cancelFrame) {
      this._cancel();
      this._request();
    }
  }

  tick(...args: Parameters<FC>): void {
    // Make sure the queue is empty.
    this._assertEmptyQueue();

    // Request the next frame if onDemand is false.
    if (!this._onDemand) this._request();

    // Return early if the ticker has no listeners for _active_ phases.
    if (this._empty) return;

    // Fill the queue with listeners and return early if there are no listeners
    // to call.
    if (!this._fillQueue().length) {
      this._empty = true;
      return;
    }

    // Request the next frame if onDemand is true.
    if (this._onDemand) this._request();

    try {
      this._processQueue(...args);
    } catch (error) {
      // A failed tick leaves the queue populated. Don't schedule another one.
      this.paused = true;
      throw error;
    }
  }

  on(
    phase: P,
    frameCallback: UnionToIntersection<FC>,
    frameCallbackId?: FrameCallbackId,
  ): FrameCallbackId {
    const id = super.on(phase, frameCallback, frameCallbackId);
    this._empty = false;
    this._request();
    return id;
  }

  once(
    phase: P,
    frameCallback: UnionToIntersection<FC>,
    frameCallbackId?: FrameCallbackId,
  ): FrameCallbackId {
    const id = super.once(phase, frameCallback, frameCallbackId);
    this._empty = false;
    this._request();
    return id;
  }

  // Only a frame delivered by the provider consumes the pending request.
  // A direct call to tick() leaves that request in place.
  protected _onFrame = (...args: Parameters<FC>) => {
    this._cancelFrame = null;
    this.tick(...args);
  };

  protected _request(): void {
    if (this._paused || this._cancelFrame || (this._onDemand && this._empty)) return;
    this._cancelFrame = this._requestFrame(this._onFrame as FC);
  }

  protected _cancel(): void {
    const cancel = this._cancelFrame;
    if (!cancel) return;
    this._cancelFrame = null;
    cancel();
  }
}
