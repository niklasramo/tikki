# Tikki

Tikki is a game/animation loop _orchestrator_ that allows you to group frame callbacks into _phases_ and dynamically modify their execution order. It's a simple and powerful abstraction that covers many use cases. Tikki is built on top of [`Eventti`](https://github.com/niklasramo/eventti), a highly optimized and battle-tested event emitter.

- 🎯 Simple and intuitive API.
- 🪶 Small footprint (~1kB minified and brotlied).
- ⚙️ Works in Node.js and browser environments out of the box.
- 🍦 Written in TypeScript with strict type definitions.
- 🤖 Extensively tested.
- 💝 Free and open source, MIT Licensed.

## Install

Tikki requires Eventti 4.1.0 or later in the 4.x series. Earlier versions can remove a new callback when a queued one-off callback runs with the same id.

### Node

```
npm install tikki@4 eventti@^4.1.0
```

```ts
import { Ticker } from 'tikki';
const ticker = new Ticker();
```

The default Node scheduler uses timers.

Tikki uses your project's TypeScript environment. Node and Web Worker projects can keep `skipLibCheck: false` without loading DOM or WebXR declarations.

### Browser

```html
<script type="importmap">
  {
    "imports": {
      "eventti": "https://cdn.jsdelivr.net/npm/eventti@4.1.0/dist/index.js",
      "tikki": "https://cdn.jsdelivr.net/npm/tikki@4/dist/index.js"
    }
  }
</script>
<script type="module">
  import { Ticker } from 'tikki';
  const ticker = new Ticker();
</script>
```

### Upgrading from 3.x

- Install Eventti 4.1.0 or a newer 4.x version alongside Tikki 4.
- Only projects using [WebXR](#webxr) need WebXR types. You can remove any WebXR declarations you added solely to get Tikki 3 to compile.
- `AutoTickerOptions` is now a type alias. If you augmented the old interface, use an intersection type instead.
- Change phases by assigning [`ticker.phases`](#tickerphases). The array is now readonly in TypeScript. You can reuse existing arrays, including tuples declared with `as const`.
- If your `AutoTicker` callback needs more than a timestamp or expects a different first argument, supply a matching [frame provider](#custom-frame-request). This also applies when you start paused. For a purely manual loop, use `Ticker`.
- Pass the phase along with the id when calling `off`. TypeScript rejects `off(undefined, id)`. In JavaScript that call now does nothing, so use `off()` to clear the ticker.
- If a callback throws, `AutoTicker` now pauses and cancels its pending frame. The failed ticker still rejects subsequent ticks.

## Usage

Tikki comes in two flavors: `Ticker` and `AutoTicker`.

`Ticker` class is basically just a thin wrapper around [Eventti](https://github.com/niklasramo/eventti)'s `Emitter` with a few tweaks to make it more suitable for our specific use case of orchestrating frame callbacks:

- It groups frame callbacks into _phases_. Assign [`ticker.phases`](#tickerphases) to choose which phases run and in what order. For example, you can run physics twice before rendering by assigning `['physics', 'physics', 'render']`.
- It replaces the `emit` method with a `tick` method, which executes all the frame callbacks of all the phases (in the order defined in `ticker.phases`) with the arguments you provide. You can think of it as a "batched emit" method.

`AutoTicker` class extends the `Ticker` class and provides extra features to automatically tick the ticker on every animation frame, so it can be used as a drop-in replacement for your basic animation loop. It defaults to `requestAnimationFrame` and falls back to `setTimeout` in environments where `requestAnimationFrame` is not supported. You can also provide your own `requestFrame` method if you wish.

### Basic usage

```ts
import { Ticker } from 'tikki';

// Define allowed phases. If you don't provide these explicitly then the allowed
// phases are inferred from the phases you provide to the ticker on
// instantiation. If you don't provide any phases then any string, number or
// symbol will be allowed as a valid phase.
type Phases = 'a' | 'b' | 'c';

// Define the frame callback type. This is optional, but it's recommended to
// provide a custom type if you want to enforce the frame callback arguments.
type FrameCallback = (time: number, dt: number) => void;

// Create a ticker instance and define the phases.
const phases = ['a', 'b', 'c'] as const;
const ticker = new Ticker<Phases, FrameCallback>({ phases });

// Register callbacks before the first tick.
const id = ticker.on('a', (time, dt) => console.log('a', time, dt));
ticker.on('b', (time, dt) => console.log('b', time, dt));
ticker.once('c', (time, dt) => console.log('c once', time, dt));

ticker.tick(16, 16); // a, b, c once
ticker.phases = ['b', 'a'];
ticker.tick(32, 16); // b, a
ticker.phases = phases; // Reuse the original array.
ticker.tick(48, 16); // a, b

ticker.off('a', id); // Remove a specific registration.
ticker.off('b'); // Remove all callbacks from b.
ticker.off(); // Remove every callback, including those in inactive phases.
```

### Automatic ticking

Using `AutoTicker` is the same as using `Ticker`, but it ticks automatically on every animation frame. You can also pause and unpause the ticker at any time.

```ts
import { AutoTicker } from 'tikki';

// Create ticker. It will start ticking automatically right away.
const ticker = new AutoTicker({ phases: ['a', 'b', 'c'] });

// Add some frame callbacks to the phases. By default the AutoTicker provides
// only the time of the frame to the frame callbacks.
ticker.on('a', (time) => console.log('a', time));
ticker.on('b', (time) => console.log('b', time));
ticker.on('c', (time) => console.log('c', time));

// Pause the ticker any time you want.
ticker.paused = true;

// And unpause it again when needed.
ticker.paused = false;
```

### On-demand ticking

With `onDemand: true`, the ticker stops requesting frames when a tick finds no callbacks in active phases. It requests the next frame before running callbacks, so the last callback may leave one pending frame. Registering a callback or assigning a nonempty array to [`ticker.phases`](#tickerphases) wakes the ticker unless it is paused.

```ts
import { AutoTicker } from 'tikki';

const ticker = new AutoTicker({ phases: ['paint'], onDemand: true });
ticker.once('paint', (time) => console.log('paint', time));
```

### Fixed-step game loop

What if your game needs three physics updates before the next paint? Give physics its own `Ticker` and tick it inside an `AutoTicker` callback. The browser sets the pace for drawing. You set the pace for physics.

This example moves an element with `id="ball"` back and forth. Each physics step takes its own snapshot, so a callback added during one step can run in the next step of the same display frame.

```ts
import { AutoTicker, Ticker } from 'tikki';

const ball = document.getElementById('ball')!;
const frames = new AutoTicker({ phases: ['update', 'draw'], paused: document.hidden });
const physics = new Ticker<'move' | 'bounce', (dt: number) => void>({
  phases: ['move', 'bounce'],
});

const step = 1 / 120; // Seconds per physics step.
let lastTime: number | undefined;
let elapsed = 0;
let x = 0;
let speed = 120;

physics.on('move', (dt) => {
  x += speed * dt;
});
physics.on('bounce', () => {
  if (x >= 240 || x <= 0) speed = -speed;
});

frames.on('update', (time) => {
  elapsed += (time - (lastTime ?? time)) / 1000;
  lastTime = time;

  // Catch up at most eight steps per frame. Keep the fractional remainder.
  const steps = Math.floor(elapsed / step);
  elapsed -= steps * step;
  for (let i = 0; i < Math.min(steps, 8); i++) physics.tick(step);
});

frames.on('draw', () => {
  ball.style.transform = `translateX(${x}px)`;
});

document.addEventListener('visibilitychange', () => {
  lastTime = undefined;
  frames.paused = document.hidden;
});
```

Repeating a phase in a single ticker's phase list works too if you want the same snapshot and arguments for every repetition.

### Batching DOM reads and writes

For an occasional job, [on-demand ticking](#on-demand-ticking) and `once()` work nicely. Queue both phases up front. A write registered inside a read waits until the next tick.

If the same jobs run on every scroll, register them once and request a tick only when something changes. Here's a scroll progress bar. Give `#progress` a width of `100%` and a `transform-origin` of `left`.

```ts
import { Ticker } from 'tikki';

const bar = document.getElementById('progress')!;
const ticker = new Ticker({ phases: ['read', 'write'] });
let pending = false;
let progress = 0;

ticker.on('read', () => {
  const root = document.documentElement;
  const distance = root.scrollHeight - root.clientHeight;
  progress = distance > 0 ? Math.max(0, Math.min(1, root.scrollTop / distance)) : 0;
});

ticker.on('write', () => {
  bar.style.transform = `scaleX(${progress})`;
  pending = false;
});

function invalidate() {
  if (pending) return;
  pending = true;
  requestAnimationFrame(ticker.tick);
}

window.addEventListener('scroll', invalidate);
window.addEventListener('resize', invalidate);
invalidate();
```

`tick` is bound to the ticker. You can hand it straight to the browser. Even if a hundred events arrive before the next frame, the bar gets one read and one write.

### Custom frame request

The default provider supplies one timestamp in milliseconds. To pass a delta too, create your own provider. Here the first delta is zero, including after a pause cancels a pending frame.

```typescript
import { AutoTicker } from 'tikki';

// Define the frame callback type.
type FrameCallback = (time: number, deltaTime: number) => void;

// Create a custom frame request that tracks time and delta time.
const createDeltaRequestFrame = () => {
  let prevTime: number | undefined;

  // The frame request method should accept a single argument - a callback which
  // receives any arguments you see fit. These arguments are then passed to the
  // frame callbacks.
  return (callback: FrameCallback) => {
    const rafId = requestAnimationFrame((time) => {
      const deltaTime = time - (prevTime ?? time);
      prevTime = time;
      callback(time, deltaTime);
    });

    // The frame request method should return a function that cancels the
    // frame request.
    return () => {
      prevTime = undefined;
      cancelAnimationFrame(rafId);
    };
  };
};

// Provide the custom requestFrame method to the ticker on init.
const ticker = new AutoTicker<'test', FrameCallback>({
  phases: ['test'],
  requestFrame: createDeltaRequestFrame(),
});

// Add a frame callback to the ticker.
ticker.on('test', (time, deltaTime) => {
  console.log(time, deltaTime);
});
```

### WebXR

Use `createXrRequestFrame` to request animation frames from an [XRSession](https://developer.mozilla.org/en-US/docs/Web/API/XRSession).

Tikki infers the session and frame types from your project's `navigator.xr` declarations. If TypeScript doesn't know about `navigator.xr` yet, install the WebXR types in your browser project.

```sh
npm install --save-dev @types/webxr
```

Include `"webxr"` in `compilerOptions.types` in your browser project's `tsconfig.json`, keeping any existing entries. If you set `compilerOptions.lib` explicitly, include `"DOM"` there too.

```typescript
import { AutoTicker, createXrRequestFrame, type XrFrameCallback } from 'tikki';

const xrTicker = await navigator.xr?.requestSession('immersive-vr').then((xrSession) => {
  return new AutoTicker<'test', XrFrameCallback>({
    phases: ['test'],
    requestFrame: createXrRequestFrame(xrSession),
  });
});
```

Sometimes you might need to switch the `requestFrame` method on the fly, e.g. when entering/exiting [XRSession](https://developer.mozilla.org/en-US/docs/Web/API/XRSession). Tikki covers this use case and allows you to change the `requestFrame` method dynamically at any time. We just need to inform `AutoTicker` of all the possible `requestFrame` type variations.

```typescript
import { AutoTicker, createXrRequestFrame } from 'tikki';

// A regular frame supplies only the time. An XR frame supplies both values.
type FrameCallback = (time: number, frame?: XRFrame) => void;

// Create ticker.
const ticker = new AutoTicker<'test', FrameCallback>({
  phases: ['test'],
});

// At any point later on we can switch the requestFrame method.
navigator.xr?.requestSession('immersive-vr').then((xrSession) => {
  ticker.requestFrame = createXrRequestFrame(xrSession);
});

// We can then check the arguments with type-safety inside the frame callbacks.
ticker.on('test', (time, frame) => {
  if (frame) {
    console.log('XR Frame!', time);
  } else {
    console.log('Normal Frame', time);
  }
});
```

## API

- [Ticker](#ticker)
  - [phases](#tickerphases)
  - [dedupe](#tickerdedupe)
  - [getId](#tickergetid)
  - [on( phase, frameCallback, [ frameCallbackId ] )](#tickeron)
  - [once( phase, frameCallback, [ frameCallbackId ] )](#tickeronce)
  - [off( [ phase, [ frameCallbackId ] ] )](#tickeroff)
  - [count( [ phase ] )](#tickercount)
  - [tick( [ ...args ] )](#tickertick)
- [AutoTicker](#autoticker)
  - [paused](#autotickerpaused)
  - [onDemand](#autotickerondemand)
  - [requestFrame](#autotickerrequestframe)

### Ticker

`Ticker` class wraps [`Eventti`](https://github.com/niklasramo/eventti)'s API and replaces the `emit` method with a `tick` method.

The `tick` method loops over the active phases (events) and collects all the frame callbacks (listeners) from them into a queue, and finally processes the queue executing the frame callbacks with the arguments you provide to the `tick` method. You can think of it as a "batched emit" method.

Accepts a [`TickerOptions`](#tickeroptions) object as its only argument.

**Syntax**

```
const ticker = new Ticker( [ options ] );
```

**Options**

- **phases**
  - See [phases](#tickerphases) docs.
  - Accepts: [`readonly Phase[]`](#phase).
  - Optional. Defaults to `[]`.
- **dedupe**
  - See [dedupe](#tickerdedupe) docs.
  - Accepts: [`TickerDedupe`](#tickerdedupe-1).
  - Optional. Defaults to `"add"`.
- **getId**
  - See [getId](#tickergetid) docs.
  - Accepts: `(frameCallback: FrameCallback) => FrameCallbackId`.
  - Optional. Defaults to `() => Symbol()`.

#### ticker.phases

Type: [`readonly Phase[]`](#phase).

Change the active phases or their order by assigning `ticker.phases`. You can reuse an existing array. If you assign it during a tick, the change takes effect on the next tick.

Tikki keeps the array you give it, so treat it as readonly even through other references. In-place changes such as `push()` or `reverse()` are unsupported. They bypass the setter that tells an idle `AutoTicker` to check for work.

Repeating a phase runs its recurring callbacks for each occurrence. A one-off callback still runs only once.

TypeScript infers the phase names from the array. To start without active phases, use `new Ticker()` or specify the allowed names with `new Ticker<'read' | 'write'>()`. An empty array literal alone can infer `never`.

#### ticker.dedupe

Type: [`TickerDedupe`](#tickerdedupe-1).

Ids are scoped to a phase. You can use the same id for a read and a write. If you reuse an id within a phase, `dedupe` decides what happens.

- `"add"`: the existing callback (of the id) is removed and the new callback is appended to the phase's callback queue.
- `"update"`: the existing callback (of the id) is replaced with the new callback without changing the index of the callback in the phase's callback queue.
- `"ignore"`: the new callback is silently ignored and not added to the phase.
- `"throw"`: as the name suggests an error will be thrown.

#### ticker.getId

Type:

```ts
(frameCallback: FrameCallback) => FrameCallbackId;
```

When you omit the id, `on()` and `once()` pass the original frame callback to `getId`. By default you get a fresh `Symbol()`. Your own function can return any value except `undefined`. A counter is fine. Registration is still in progress, so avoid ticking the ticker or changing its registrations inside `getId`.

#### ticker.on()

Add a frame callback to a phase.

**Syntax**

```
ticker.on( phase, frameCallback, [ frameCallbackId ] );
```

**Parameters**

1. **phase**
   - The name of the phase you want to add the frame callback to.
   - Accepts: [`Phase`](#phase).
2. **frameCallback**
   - A frame callback that will be called on tick (if the phase is active).
   - Accepts: [`FrameCallback`](#framecallback).
3. **frameCallbackId**
   - The id for the frame callback. If not provided, the id will be generated by the `ticker.getId` method.
   - Accepts: [`FrameCallbackId`](#framecallbackid).
   - Optional.

**Returns**

A [frame callback id](#framecallbackid), which can be used to remove this specific callback. Unless manually provided via arguments this will be whatever the `ticker.getId` method spits out, and by default it spits out symbols which are guaranteed to be always unique.

#### ticker.once()

Add a one-off frame callback to a phase. This works identically to the `on` method with the exception that the frame callback is removed immediately before its first call. Please refer to the [`on`](#tickeron) method for more information.

**Syntax**

```
ticker.once( phase, frameCallback, [ frameCallbackId ] );
```

#### ticker.off()

Call `off()` to remove all registrations, `off(phase)` to clear one phase or `off(phase, id)` to remove one registration. Passing `undefined` as the id clears the whole phase. Supplying an id without a phase is a type error and does nothing at runtime.

Removing callbacks leaves the current tick's snapshot intact. To stop a continuous `AutoTicker` from requesting frames, set `paused` to `true`.

**Syntax**

```
ticker.off();
ticker.off(phase);
ticker.off(phase, frameCallbackId);
```

**Parameters**

1. **phase**
   - The phase you want to remove frame callbacks from. Required when passing a callback id.
   - Accepts: [`Phase`](#phase).
2. **frameCallbackId**
   - The id of the frame callback you want to remove.
   - Accepts: [`FrameCallbackId`](#framecallbackid).
   - Optional.

#### ticker.count()

Returns the frame callback count for a phase if _phase_ is provided. Otherwise returns the frame callback count for the whole ticker.

**Syntax**

```
ticker.count( [ phase ] )
```

**Parameters**

1. **phase**
   - The phase you want to get the frame callback count for.
   - Accepts: [`Phase`](#phase).
   - Optional.

#### ticker.tick()

Each tick takes a snapshot of the active phases and their callbacks before the first callback runs. Changing the phase order or adding, removing or replacing callbacks affects the next tick. A callback added by an earlier phase waits even if its own phase has yet to run.

Callbacks run synchronously. Tikki doesn't wait for returned promises or handle their rejections. Calling `tick()` on the same ticker while it's already ticking throws. A successful manual `AutoTicker.tick()` leaves any pending frame request in place.

**What if a callback throws?**

If an error escapes a callback, Tikki skips the rest of the tick and lets the error propagate. That way a write won't run with stale data after a failed read. `AutoTicker` handles this once per batch. It pauses and cancels its pending frame, even when you called `tick()` manually.

The unfinished queue stays in place. Further ticks on that instance throw, even after `off()` or unpausing. If you can safely continue, handle the error inside the callback. The other callbacks will run as usual. Otherwise, fix the application state and create a new ticker. Tikki doesn't roll back work you've already done.

**Syntax**

```
ticker.tick( [ ...args ] )
```

**Parameters**

1. **...args**
   - Any arguments you see fit. Just remember to provide your custom `FrameCallback` type to `Ticker` when using TypeScript, as demonstrated in [Basic usage](#basic-usage).
   - Accepts: `any`.
   - Optional.

### AutoTicker

`AutoTicker` class extends `Ticker` class and (as the name says) ticks automatically so you don't have to manually call the `tick` method in your own loop. It defaults to `requestAnimationFrame` and falls back to `setTimeout` in environments where `requestAnimationFrame` is not supported.

`AutoTicker` has all the same methods and options as `Ticker`, and a few extra options/properties to control the auto-ticking. Please refer to the [Ticker](#ticker)'s API for anything that's not explicitly documented here. We only document the differences and additions here.

Accepts an [`AutoTickerOptions`](#autotickeroptions) object as its only argument.

**Syntax**

```
const ticker = new AutoTicker( [ options ] );
```

**Options**

- **paused**
  - See [paused](#autotickerpaused) docs.
  - Accepts: `boolean`.
  - Optional. Defaults to `false`.
- **onDemand**
  - See [onDemand](#autotickerondemand) docs.
  - Accepts: `boolean`.
  - Optional. Defaults to `false`.
- **requestFrame**
  - See [requestFrame](#autotickerrequestframe) docs.
  - Accepts a [`RequestFrame`](#requestframe) function.
  - Defaults to `createRequestFrame()`, which uses `requestAnimationFrame` when available and falls back to `setTimeout`. TypeScript requires a custom provider when your callback cannot be called with just a numeric timestamp.

#### autoticker.paused

Type: `boolean`.

Set to `true` to cancel the pending frame and pause automatic ticking. Manual ticks still work while paused. An [uncaught callback error](#tickertick) also pauses the ticker and leaves the tick unfinished.

#### autoticker.onDemand

Type: `boolean`.

Set to `true` for [on-demand ticking](#on-demand-ticking) or `false` for continuous ticking. You can change this setting at any time.

#### autoticker.requestFrame

Type: [`RequestFrame`](#requestframe).

The provider should schedule the callback once, on a future frame, and return a function that cancels the request without throwing. Switching providers cancels any pending request and schedules its replacement with the new provider.

To restore the default provider, import `createRequestFrame` from `tikki` and assign `ticker.requestFrame = createRequestFrame()`. Its optional `fallbackFPS` argument defaults to 60 and only affects the timer fallback. For [WebXR](#webxr), use `createXrRequestFrame(xrSession)`. See [Custom frame request](#custom-frame-request).

### Types

Here's a list of all the types that you can import from `tikki`.

```ts
import type {
  Phase,
  AutoTickerDefaultFrameCallback,
  XrFrameCallback,
  FrameCallback,
  FrameCallbackId,
  TickerDedupe,
  TickerOptions,
  AutoTickerOptions,
  RequestFrame,
  CancelFrame,
} from 'tikki';
```

#### Phase

```ts
type Phase = string | number | symbol;
```

#### FrameCallback

```ts
type FrameCallback = (...args: any) => void;
type AutoTickerDefaultFrameCallback = (time: number) => void;
```

With [WebXR types](#webxr) enabled, `XrFrameCallback` is the session's `XRFrameRequestCallback`. Without them, `XrFrameCallback` and the session parameter of `createXrRequestFrame` resolve to `never`.

#### FrameCallbackId

```ts
type FrameCallbackId = null | string | number | symbol | bigint | Function | Object;
```

#### TickerDedupe

```ts
type TickerDedupe = 'add' | 'update' | 'ignore' | 'throw';
```

#### TickerOptions

```ts
interface TickerOptions<P extends Phase = Phase> {
  phases?: readonly P[];
  dedupe?: TickerDedupe;
  getId?: (frameCallback: FrameCallback) => FrameCallbackId;
}
```

#### AutoTickerOptions

```ts
type AutoTickerOptions<
  P extends Phase = Phase,
  FC extends FrameCallback = AutoTickerDefaultFrameCallback,
> = TickerOptions<P> & {
  paused?: boolean;
  onDemand?: boolean;
} & ([FC] extends [AutoTickerDefaultFrameCallback]
    ? { requestFrame?: RequestFrame<FC> }
    : { requestFrame: RequestFrame<FC> });
```

#### RequestFrame

```ts
type RequestFrame<FC extends FrameCallback = (time: number) => void> = (
  callback: FC,
) => CancelFrame;
```

#### CancelFrame

```ts
type CancelFrame = () => void;
```

## Running the tests

After `npm ci`, run `npm run test-node` for the Node suite or `npm run test-browser` for the browser suite. Both commands build the tests first. The browser suite requires `BROWSERSTACK_USERNAME` and `BROWSERSTACK_ACCESS_KEY`.

Run `npm test` to check the source and generated types and run both suites.

## License

Copyright © 2022-2025, Niklas Rämö (inramo@gmail.com). Licensed under the MIT license.
