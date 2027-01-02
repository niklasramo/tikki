// Copied the idea for this test suite from the awesome mitt library:
// https://github.com/developit/mitt/blob/main/test/test-types-compilation.ts
// All credit goes there!

import {
  Ticker,
  AutoTicker,
  createRequestFrame,
  createXrRequestFrame,
  type TickerOptions,
  type AutoTickerOptions,
  type XrFrameCallback,
} from '../../src/index.js';

//
// Ticker
//

{
  // Allowed phases should be inferred from Ticker options if not explicitly
  // provided.

  const ticker = new Ticker({ phases: ['a', 'b'] });

  ticker.on('a', () => {});
  ticker.on('b', () => {});

  ticker.once('a', () => {});
  ticker.once('b', () => {});

  // @ts-expect-error
  ticker.on('c', () => {});

  // @ts-expect-error
  ticker.once('c', () => {});
}

{
  // Allowed phases should be respected when explicitly provided.

  const ticker = new Ticker<'a' | 'b' | symbol | 1>({ phases: ['a'] });

  ticker.on('a', () => {});
  ticker.on('b', () => {});
  ticker.on(Symbol(), () => {});
  ticker.on(1, () => {});

  ticker.once('a', () => {});
  ticker.once('b', () => {});
  ticker.once(Symbol(), () => {});
  ticker.once(1, () => {});

  // @ts-expect-error
  ticker.on('c', () => {});

  // @ts-expect-error
  ticker.on(0, () => {});

  // @ts-expect-error
  ticker.once('c', () => {});

  // @ts-expect-error
  ticker.once(0, () => {});
}

{
  // By default listeners and tick method should accept any arguments.

  const ticker = new Ticker({ phases: ['a'] });

  ticker.tick(1);

  ticker.on('a', () => {});
  ticker.on('a', (_arg1: number) => {});
  ticker.on('a', (_arg1: string, _arg2: any) => {});

  ticker.once('a', () => {});
  ticker.once('a', (_arg1: number) => {});
  ticker.once('a', (_arg1: string, _arg2: any) => {});

  ticker.tick();
  ticker.tick('foo', 'bar', 1, 2, [], {});
}

{
  type CustomFrameCallback =
    ((a: number, b?: undefined) => void) | ((a: string, b: [number]) => void);

  const ticker = new Ticker<'test', CustomFrameCallback>({
    phases: ['test'],
  });

  ticker.tick('', [1]);

  ticker.tick(1);

  ticker.on('test', (a, b) => {
    const foo: string | number = a;
    const bar: undefined | [number] = b;
    console.log(foo, bar);
  });

  ticker.on('test', (a) => {
    const foo: string | number = a;
    console.log(foo);
  });

  // @ts-expect-error
  ticker.tick(1, 2);

  // @ts-expect-error
  ticker.tick('');
}

//
// AutoTicker
//

{
  // By default tick method arguments should be equal with listener arguments.
  // By default listeners should accept only one argument, a timestamp,
  // which is a number.

  const ticker = new AutoTicker({ phases: ['a'] });

  ticker.tick(1);

  ticker.on('a', () => {});
  ticker.on('a', (_t: number) => {});

  ticker.once('a', () => {});
  ticker.once('a', (_t: number) => {});

  // @ts-expect-error
  ticker.tick();

  // @ts-expect-error
  ticker.tick('foo');

  // @ts-expect-error
  ticker.tick(1, 2);

  // @ts-expect-error
  ticker.on('a', (_t: string) => {});

  // @ts-expect-error
  ticker.on('a', (_t: number, x: any) => {});

  // @ts-expect-error
  ticker.once('a', (_t: string) => {});

  // @ts-expect-error
  ticker.once('a', (_t: number, x: any) => {});
}

{
  // When FrameCallback type is explicitly provided the listeners and tick
  // method should respect the callback's arguments.

  type CustomFrameCallback = (time: number, deltaTime: number) => void;

  const requestFrame = (callback: CustomFrameCallback) => {
    const handle = setTimeout(() => callback(1, 2), 1000 / 60);
    return () => clearTimeout(handle);
  };

  const ticker = new AutoTicker<string, CustomFrameCallback>({
    phases: ['a'],
    requestFrame,
  });

  ticker.on('a', () => {});
  ticker.on('a', (_t: number) => {});
  ticker.on('a', (_t: number, _dt: number) => {});

  ticker.once('a', () => {});
  ticker.once('a', (_t: number) => {});
  ticker.once('a', (_t: number, _dt: number) => {});

  ticker.tick(1, 2);

  // @ts-expect-error
  ticker.on('a', (_t: string) => {});

  // @ts-expect-error
  ticker.on('a', (_t: number, _dt: string) => {});

  // @ts-expect-error
  ticker.on('a', (_t: number, _dt: number, _foo: any) => {});

  // @ts-expect-error
  ticker.once('a', (_t: string) => {});

  // @ts-expect-error
  ticker.once('a', (_t: number, _dt: string) => {});

  // @ts-expect-error
  ticker.once('a', (_t: number, _dt: number, _foo: any) => {});

  // @ts-expect-error
  ticker.tick();

  // @ts-expect-error
  ticker.tick(1);

  // @ts-expect-error
  ticker.tick('foo');

  // @ts-expect-error
  ticker.tick(1, 'foo');
}

{
  // FrameCallback type should be inferred from requestFrame method if not
  // explicitly provided.

  type CustomFrameCallback = (time: number, deltaTime: number) => void;

  const requestFrame = (callback: CustomFrameCallback) => {
    const handle = setTimeout(() => callback(1, 2), 1000 / 60);
    return () => clearTimeout(handle);
  };

  const ticker = new AutoTicker({
    phases: ['a'],
    requestFrame,
  });

  ticker.on('a', () => {});
  ticker.on('a', (_t: number) => {});
  ticker.on('a', (_t: number, _dt: number) => {});

  ticker.once('a', () => {});
  ticker.once('a', (_t: number) => {});
  ticker.once('a', (_t: number, _dt: number) => {});

  ticker.tick(1, 2);

  // @ts-expect-error
  ticker.on('a', (_t: string) => {});

  // @ts-expect-error
  ticker.on('a', (_t: number, _dt: string) => {});

  // @ts-expect-error
  ticker.on('a', (_t: number, _dt: number, _foo: any) => {});

  // @ts-expect-error
  ticker.once('a', (_t: string) => {});

  // @ts-expect-error
  ticker.once('a', (_t: number, _dt: string) => {});

  // @ts-expect-error
  ticker.once('a', (_t: number, _dt: number, _foo: any) => {});

  // @ts-expect-error
  ticker.tick();

  // @ts-expect-error
  ticker.tick(1);

  // @ts-expect-error
  ticker.tick('foo');

  // @ts-expect-error
  ticker.tick(1, 'foo');
}

{
  // You should not be able to provide a requestFrame method with incorrect
  // signature.

  type CustomFrameCallback = (time: number, deltaTime: number) => void;

  const ticker = new AutoTicker<string, CustomFrameCallback>({
    phases: ['a'],
    // @ts-expect-error
    requestFrame: createRequestFrame(),
  });

  // @ts-expect-error
  ticker.requestFrame = createRequestFrame();
}

{
  const ticker = new Ticker({ phases: ['read', 'write'] });
  const total: number = ticker.count();
  const active: number = ticker.count('read');
  void [total, active];
}

{
  const phases = ['read', 'write'] as const;
  const ticker = new Ticker({ phases });
  const auto = new AutoTicker({ phases });
  ticker.phases = phases;
  auto.phases = phases;
  ticker.on('read', () => {});
  auto.once('write', (time) => time.toFixed());

  // @ts-expect-error A readonly tuple still infers the allowed phases.
  auto.on('other', () => {});
  // @ts-expect-error Assigned arrays must use the inferred phase names.
  auto.phases = ['other'];
  // @ts-expect-error The property accepts assignments but the array is readonly.
  ticker.phases.push('read');
  // @ts-expect-error AutoTicker also exposes a readonly array.
  auto.phases.reverse();
}

{
  const manualOptions: TickerOptions = {};
  const autoOptions: AutoTickerOptions = {};
  const ticker: Ticker = new Ticker(manualOptions);
  const auto: AutoTicker = new AutoTicker(autoOptions);
  ticker.on(Symbol(), () => {});
  auto.on(1, (time) => time.toFixed());
  auto.off();
  auto.off(1);
  auto.off(1, null);
  auto.off(1, undefined);
  // @ts-expect-error An id must be accompanied by a phase.
  auto.off(undefined, 0);
}

{
  type Step = (time: number, dt: number) => void;

  // @ts-expect-error The default provider only passes a timestamp.
  new AutoTicker<'step', Step>();
  // @ts-expect-error Pausing does not make the default provider compatible.
  new AutoTicker<'step', Step>({ phases: ['step'], paused: true });
  // @ts-expect-error The timestamp is a number.
  new AutoTicker<'step', (name: string) => void>({ phases: ['step'] });
  // @ts-expect-error Each callback in the union must accept a timestamp.
  new AutoTicker<'step', Step | ((time: number) => void)>();
  // @ts-expect-error A named options object needs the custom provider too.
  const missing: AutoTickerOptions<'step', Step> = { phases: ['step'] };
  void missing;

  const options: AutoTickerOptions<'step', Step> = {
    phases: ['step'],
    requestFrame: (callback) => {
      const id = setTimeout(() => callback(16, 16), 16);
      return () => clearTimeout(id);
    },
  };
  const ticker = new AutoTicker(options);
  ticker.tick(16, 16);
  // @ts-expect-error Both arguments are required.
  ticker.tick(16);
}

{
  const auto = new AutoTicker({
    phases: ['draw'],
    requestFrame(callback) {
      // @ts-expect-error An inline provider gets a timestamp callback by default.
      callback('now');
      const id = requestAnimationFrame(callback);
      return () => cancelAnimationFrame(id);
    },
  });
  auto.on('draw', (time) => time.toFixed());
}

declare const session: XRSession;
{
  // @ts-expect-error The timestamp alone cannot supply an XR frame.
  new AutoTicker<'draw', XrFrameCallback>();
  const requestFrame = createXrRequestFrame(session);
  const xr = new AutoTicker({ phases: ['draw'], requestFrame });
  xr.on('draw', (time, frame) => {
    time.toFixed();
    frame.getViewerPose;
  });
  // @ts-expect-error An XR frame is required.
  xr.tick(1);

  const mixed = new AutoTicker<'draw', (time: number, frame?: XRFrame) => void>();
  mixed.requestFrame = requestFrame;
  mixed.requestFrame = createRequestFrame();
  mixed.tick(1);
  new AutoTicker<'draw', () => void>();
}
