// Read the session type from the app's WebXR declarations without loading
// DOM globals into Node or worker projects.
type XrSession = typeof globalThis extends {
  navigator: { xr?: { requestSession(...args: never[]): Promise<infer Session> } | undefined };
}
  ? Extract<
      Session,
      {
        requestAnimationFrame(callback: () => void): number;
        cancelAnimationFrame(id: number): void;
      }
    >
  : never;

/** Enable WebXR types in the browser project to get the XR frame callback. */
export type XrFrameCallback = Parameters<XrSession['requestAnimationFrame']>[0];

/** Requires WebXR declarations, e.g. `@types/webxr`, in the calling project. */
export function createXrRequestFrame(xrSession: XrSession) {
  return (callback: XrFrameCallback) => {
    const id = xrSession.requestAnimationFrame(callback);
    return () => xrSession.cancelAnimationFrame(id);
  };
}
