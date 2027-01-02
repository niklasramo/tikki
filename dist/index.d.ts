import { Emitter, EmitterDedupe, EventListenerId, EventName } from "eventti";
type UnionToIntersection<U> = (U extends any ? (x: U) => void : never) extends ((x: infer I) => void) ? I : never;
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
export declare const TickerDedupe: {
  readonly ADD: 'add';
  readonly UPDATE: 'update';
  readonly IGNORE: 'ignore';
  readonly THROW: 'throw';
};
export declare class Ticker<P extends Phase = Phase, FC extends FrameCallback = FrameCallback> {
  protected _phases: readonly P[];
  protected _queue: FC[][];
  protected _queueLengths: number[];
  protected _emitter: Emitter<Record<P, FC>>;
  protected _getListeners: (phase: P) => FC[] | null;
  constructor(options?: TickerOptions<P>);
  /**
   * Assign `ticker.phases` to change the active phases or their order.
   * You can reuse an existing array. In-place changes are unsupported.
   */
  get phases(): readonly P[];
  set phases(phases: readonly P[]);
  get dedupe(): TickerDedupe;
  set dedupe(dedupe: TickerDedupe);
  get getId(): (frameCallback: FrameCallback) => FrameCallbackId;
  set getId(getId: (frameCallback: FrameCallback) => FrameCallbackId);
  tick(...args: Parameters<FC>): void;
  on(phase: P, frameCallback: UnionToIntersection<FC>, frameCallbackId?: FrameCallbackId): FrameCallbackId;
  once(phase: P, frameCallback: UnionToIntersection<FC>, frameCallbackId?: FrameCallbackId): FrameCallbackId;
  off(phase?: P): void;
  off(phase: P, frameCallbackId?: FrameCallbackId): void;
  count(phase?: P): number;
  protected _assertEmptyQueue(): void;
  protected _fillQueue(): FC[][];
  protected _processQueue(...args: Parameters<FC>): void;
}
export type RequestFrame<FC extends FrameCallback = AutoTickerDefaultFrameCallback> = (callback: FC) => CancelFrame;
export type CancelFrame = () => void;
export type AutoTickerDefaultFrameCallback = (time: number) => void;
export type AutoTickerOptions<P extends Phase = Phase, FC extends FrameCallback = AutoTickerDefaultFrameCallback> = TickerOptions<P> & {
  paused?: boolean;
  onDemand?: boolean;
} & ([FC] extends [AutoTickerDefaultFrameCallback] ? {
  requestFrame?: RequestFrame<FC>;
} : {
  requestFrame: RequestFrame<FC>;
});
export declare class AutoTicker<P extends Phase = Phase, FC extends FrameCallback = AutoTickerDefaultFrameCallback> extends Ticker<P, FC> {
  protected _paused: boolean;
  protected _onDemand: boolean;
  protected _requestFrame: RequestFrame<FC>;
  protected _cancelFrame: CancelFrame | null;
  protected _empty: boolean;
  constructor(...args: [FC] extends [AutoTickerDefaultFrameCallback] ? [options?: AutoTickerOptions<P, FC>] : [options: AutoTickerOptions<P, FC>]);
  /**
   * Assign `ticker.phases` to change the active phases or their order.
   * Assigning a nonempty array wakes an idle ticker unless paused.
   * In-place changes bypass the setter and are unsupported.
   */
  get phases(): readonly P[];
  set phases(phases: readonly P[]);
  get paused(): boolean;
  set paused(paused: boolean);
  get onDemand(): boolean;
  set onDemand(onDemand: boolean);
  get requestFrame(): RequestFrame<FC>;
  set requestFrame(requestFrame: RequestFrame<FC>);
  tick(...args: Parameters<FC>): void;
  on(phase: P, frameCallback: UnionToIntersection<FC>, frameCallbackId?: FrameCallbackId): FrameCallbackId;
  once(phase: P, frameCallback: UnionToIntersection<FC>, frameCallbackId?: FrameCallbackId): FrameCallbackId;
  protected _onFrame: (...args: Parameters<FC>) => void;
  protected _request(): void;
  protected _cancel(): void;
}
export declare function createRequestFrame(fallbackFPS?: number): RequestFrame;
type XrSession = typeof globalThis extends {
  navigator: {
    xr?: {
      requestSession(...args: never[]): Promise<infer Session>;
    } | undefined;
  };
} ? Extract<Session, {
  requestAnimationFrame(callback: () => void): number;
  cancelAnimationFrame(id: number): void;
}> : never;
/** Enable WebXR types in the browser project to get the XR frame callback. */
export type XrFrameCallback = Parameters<XrSession['requestAnimationFrame']>[0];
/** Requires WebXR declarations, e.g. `@types/webxr`, in the calling project. */
export declare function createXrRequestFrame(xrSession: XrSession): (callback: XrFrameCallback) => () => void;
export {};