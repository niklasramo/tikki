import { assert } from 'chai';
import {
  Ticker,
  AutoTicker,
  TickerDedupe,
  createRequestFrame,
  createXrRequestFrame,
} from '../../src/index.js';

const VALID_FRAME_CALLBACK_IDS = [
  null,
  '',
  'foo',
  0,
  1,
  -1,
  Infinity,
  -Infinity,
  Symbol(),
  true,
  false,
  [],
  {},
  () => {},
];

describe('Ticker', () => {
  describe('options', () => {
    describe('phases', () => {
      it(`should default to an empty array if omitted`, () => {
        const ticker = new Ticker();
        assert.deepEqual(ticker.phases, []);
      });

      it(`should accept an array of strings, numbers and/or symbols and propagate the value to ticker.phases`, () => {
        const phases = ['', 'foo', 0, 1, -1, Infinity, -Infinity, NaN, Symbol()];
        const ticker = new Ticker({ phases });
        assert.deepEqual(ticker.phases, phases);

        phases.forEach((phase) => {
          let counter = 0;

          ticker.on(phase, () => {
            ++counter;
          });
          ticker.once(phase, () => {
            ++counter;
          });

          assert.equal(counter, 0);
          assert.equal(ticker.count(phase), 2);

          ticker.tick();

          assert.equal(counter, 2);
          assert.equal(ticker.count(phase), 1);

          ticker.off(phase);

          assert.equal(counter, 2);
          assert.equal(ticker.count(phase), 0);
        });
      });
    });

    describe('getId', () => {
      it(`should default to creating a new Symbol if omitted`, () => {
        const ticker = new Ticker({ phases: ['test'] });
        const idA = ticker.on('test', () => {});
        const idB = ticker.once('test', () => {});
        assert.equal(typeof idA, 'symbol');
        assert.equal(typeof idB, 'symbol');
        assert.notEqual(idA, idB);
      });

      it(`should accept a function that generates a new frame callback id`, () => {
        let id = 0;
        const customGetId = () => ++id;
        const ticker = new Ticker({
          phases: ['test'],
          getId: customGetId,
        });
        assert.equal(ticker.getId, customGetId);

        const idA = ticker.on('test', () => {});
        assert.equal(idA, id);

        const idB = ticker.once('test', () => {});
        assert.equal(idB, id);
      });

      it('skips getId for explicit ids and scopes them to each phase', () => {
        const ticker = new Ticker({
          phases: ['read', 'write'],
          getId: () => assert.fail(),
          dedupe: 'throw',
        });
        ticker.on('read', () => {}, 0);
        ticker.once('write', () => {}, 0);
        ticker.off('read', undefined);
        assert.equal(ticker.count('read'), 0);
        assert.equal(ticker.count('write'), 1);
      });

      it(`should receive the original frame callback as its only argument`, () => {
        const ticker = new Ticker({
          phases: ['test'],
          getId: (...args) => {
            assert.equal(args.length, 1);
            return args[0];
          },
        });

        const fcA = () => {};
        assert.equal(ticker.on('test', fcA), fcA);

        const fcB = () => {};
        assert.equal(ticker.once('test', fcB), fcB);
      });
    });

    describe('dedupe', () => {
      it(`should default to "add" if omitted`, () => {
        const ticker = new Ticker({ phases: ['test'] });
        assert.equal(ticker.dedupe, TickerDedupe.ADD);

        let result = '';
        ticker.on('test', () => void (result += '1'), 'foo');
        ticker.on('test', () => void (result += '2'));
        ticker.on('test', () => void (result += '3'), 'foo');
        ticker.tick(1);
        assert.equal(result, '23');
      });

      it('should accept a TickerDedupe value and propagate the value to ticker.dedupe', () => {
        const tickerAdd = new Ticker({ dedupe: TickerDedupe.ADD });
        assert.equal(tickerAdd.dedupe, TickerDedupe.ADD);

        const tickerUpdate = new Ticker({ dedupe: TickerDedupe.UPDATE });
        assert.equal(tickerUpdate.dedupe, TickerDedupe.UPDATE);

        const tickerIgnore = new Ticker({ dedupe: TickerDedupe.IGNORE });
        assert.equal(tickerIgnore.dedupe, TickerDedupe.IGNORE);

        const tickerThrow = new Ticker({ dedupe: TickerDedupe.THROW });
        assert.equal(tickerThrow.dedupe, TickerDedupe.THROW);
      });

      describe('add', () => {
        it(`should add the duplicate frame callback to the end of the queue`, () => {
          const ticker = new Ticker({
            phases: ['test'],
            dedupe: TickerDedupe.ADD,
          });
          let result = '';
          ticker.on('test', () => void (result += '1'), 'foo');
          ticker.on('test', () => void (result += '2'));
          ticker.on('test', () => void (result += '3'), 'foo');
          ticker.tick(1);
          assert.equal(result, '23');
        });
      });

      describe('update', () => {
        it(`should update the existing frame callback with the new frame callback`, () => {
          const ticker = new Ticker({
            phases: ['test'],
            dedupe: TickerDedupe.UPDATE,
          });
          let result = '';
          ticker.on('test', () => void (result += '1'), 'foo');
          ticker.on('test', () => void (result += '2'));
          ticker.on('test', () => void (result += '3'), 'foo');
          ticker.tick(1);
          assert.equal(result, '32');
        });
      });

      describe('ignore', () => {
        it(`should ignore the duplicate frame callback`, () => {
          const ticker = new Ticker({
            phases: ['test'],
            dedupe: TickerDedupe.IGNORE,
          });
          let result = 0;
          ticker.on('test', () => void (result = 1), 'foo');
          ticker.on('test', () => void (result = 2), 'foo');
          ticker.tick(1);
          assert.equal(result, 1);
        });
      });

      describe('throw', () => {
        it(`should throw an error`, () => {
          const ticker = new Ticker({
            phases: ['test'],
            dedupe: TickerDedupe.THROW,
          });
          ticker.on('test', () => {}, 'foo');
          assert.throws(() => ticker.on('test', () => {}, 'foo'));
        });
      });
    });
  });

  describe('ticker.on()', () => {
    describe('ticker.on(phase, frameCallback)', () => {
      it(`should return a symbol (frame callback id) by default`, () => {
        const ticker = new Ticker({ phases: ['test'] });
        assert.equal(typeof ticker.on('test', () => {}), 'symbol');
      });

      it(`should add a frame callback to a phase`, () => {
        const ticker = new Ticker({ phases: ['test'] });
        let counter = 0;

        ticker.on('test', () => void ++counter);

        ticker.tick(1);
        assert.equal(counter, 1);

        ticker.tick(2);
        assert.equal(counter, 2);
      });

      it('should allow duplicate frame callbacks', () => {
        const ticker = new Ticker({ phases: ['test'] });
        let counter = 0;
        const fc = () => void ++counter;

        ticker.on('test', fc);
        ticker.on('test', fc);
        ticker.tick(1);
        assert.equal(counter, 2);
      });
    });

    describe('ticker.on(phase, frameCallback, frameCallbackId)', () => {
      it(`should return the provided frame callback id`, () => {
        const ticker = new Ticker({ phases: ['test'] });
        assert.equal(
          ticker.on('test', () => {}, 'foo'),
          'foo',
        );
      });

      it(`should allow the id to be any value except undefined`, () => {
        VALID_FRAME_CALLBACK_IDS.forEach((frameCallbackId) => {
          const ticker = new Ticker({ phases: ['test'] });
          let counter = 0;

          ticker.on(
            'test',
            () => {
              ++counter;
            },
            frameCallbackId,
          );

          ticker.tick();
          assert.equal(ticker.count(), 1);
          assert.equal(counter, 1);

          ticker.off('test', frameCallbackId);
          assert.equal(ticker.count(), 0);
          ticker.tick();
          assert.equal(counter, 1);
        });
      });
    });
  });

  describe('ticker.once()', () => {
    describe('ticker.once(phase, frameCallback)', () => {
      it(`should return a symbol (frame callback id) by default`, () => {
        const ticker = new Ticker({ phases: ['test'] });
        assert.equal(typeof ticker.once('test', () => {}), 'symbol');
      });

      it(`should add a frame callback that triggers only once`, () => {
        const ticker = new Ticker({ phases: ['test'] });
        let counter = 0;

        ticker.once('test', () => void ++counter);

        ticker.tick(1);
        assert.equal(counter, 1);

        ticker.tick(2);
        assert.equal(counter, 1);
      });

      it('should allow duplicate frame callbacks', () => {
        const ticker = new Ticker({ phases: ['test'] });
        let counter = 0;
        const fc = () => void ++counter;

        ticker.once('test', fc);
        ticker.once('test', fc);
        ticker.tick(1);
        assert.equal(counter, 2);
      });
    });

    describe('ticker.once(phase, frameCallback, frameCallbackId)', () => {
      it(`should return the provided frame callback id`, () => {
        const ticker = new Ticker({ phases: ['test'] });
        assert.equal(
          ticker.once('test', () => {}, 'foo'),
          'foo',
        );
      });

      it(`should allow the id to be any value except undefined`, () => {
        VALID_FRAME_CALLBACK_IDS.forEach((frameCallbackId) => {
          const ticker = new Ticker({ phases: ['test'] });
          let counter = 0;

          ticker.once(
            'test',
            () => {
              ++counter;
            },
            frameCallbackId,
          );
          assert.equal(ticker.count(), 1);
          ticker.off('test', frameCallbackId);
          ticker.tick();
          assert.equal(ticker.count(), 0);
          assert.equal(counter, 0);
        });
      });
    });
  });

  describe('ticker.off()', () => {
    describe('ticker.off()', () => {
      it(`should remove all frame callbacks from the ticker`, () => {
        const ticker = new Ticker({ phases: ['a', 'b', 'c'] });

        ticker.on('a', () => assert.fail());
        ticker.on('b', () => assert.fail());
        ticker.on('c', () => assert.fail());
        ticker.off();
        ticker.tick(1);

        assert.equal(ticker.count(), 0);
      });
    });

    describe('ticker.off(phase)', () => {
      it(`should remove all frame callbacks of a specific phase`, () => {
        const ticker = new Ticker({ phases: ['pass', 'fail'] });

        ticker.on('pass', () => {});
        ticker.on('fail', () => assert.fail());
        ticker.on('fail', () => assert.fail());
        ticker.off('fail');
        ticker.tick(1);

        assert.equal(ticker.count(), 1);
      });
    });

    describe('ticker.off(phase, frameCallbackId)', () => {
      it('does not clear the ticker when an id is passed without a phase', () => {
        const ticker = new Ticker({ phases: ['a', 'b'] });
        const id = ticker.on('a', () => {}, 0);
        ticker.on('b', () => {});

        // @ts-expect-error JavaScript callers can supply an undefined phase.
        ticker.off(undefined, id);
        assert.equal(ticker.count(), 2);
      });

      it(`should remove specific frame callback of a specific phase that matches the provided frame callback id`, () => {
        const ticker = new Ticker({ phases: ['test'] });
        let value = '';
        ticker.on('test', () => {
          value += 'a';
        });
        const b = ticker.on('test', () => {
          value += 'b';
        });
        ticker.on('test', () => {
          value += 'c';
        });

        ticker.off('test', b);
        ticker.tick(1);
        assert.equal(value, 'ac');
      });
    });
  });

  describe('ticker.tick()', () => {
    it(`should emit the phases once in the defined order with correct arguments`, () => {
      const ticker = new Ticker({
        phases: ['b', 'c', 'a', 'a', 'b'],
      });

      let result = '';

      ticker.on('a', (...args) => {
        assert.equal(args.length, 1);
        assert.equal(args[0], 10);
        result += 'a';
      });

      ticker.on('b', (...args) => {
        assert.equal(args.length, 1);
        assert.equal(args[0], 10);
        result += 'b';
      });

      ticker.on('c', (...args) => {
        assert.equal(args.length, 1);
        assert.equal(args[0], 10);
        result += 'c';
      });

      ticker.tick(10);

      assert.equal(result, ticker.phases.join(''));
    });

    it('should allow changing ticker.phases dynamically', () => {
      const ticker = new Ticker({ phases: ['a', 'b'] });
      let data = '';
      ticker.on('a', () => {
        data += 'a';
      });
      ticker.on('b', () => {
        data += 'b';
        ticker.phases = ['b', 'a'];
      });
      ticker.tick(1);
      ticker.tick(2);
      assert.equal(data, 'abba');
    });

    it(`should throw an error if tick is called within a listener`, () => {
      const ticker = new Ticker({
        phases: ['test'],
      });
      ticker.on('test', () => {
        assert.throws(() => ticker.tick(0));
      });
      ticker.tick(0);
    });

    it('passes all arguments even when tick is called as a standalone function', () => {
      const ticker = new Ticker({
        phases: ['a', 'b'],
      });

      let count = 0;

      ticker.on('a', (time, deltaTime, message, ...args) => {
        assert.equal(args.length, 0);
        assert.equal(time, 1);
        assert.equal(deltaTime, 2);
        assert.equal(message, 'test');
        ++count;
      });

      ticker.on('b', (time, deltaTime, message, ...args) => {
        assert.equal(args.length, 0);
        assert.equal(time, 1);
        assert.equal(deltaTime, 2);
        assert.equal(message, 'test');
        ++count;
      });

      const tick = ticker.tick;
      tick(1, 2, 'test');
      assert.equal(count, 2);
    });

    it(`should only emit the listeners of the active phases`, () => {
      const ticker = new Ticker<'a' | 'b' | 'c'>({
        phases: ['a', 'b'],
      });

      let result = '';

      ticker.on('a', () => (result += 'a'));
      ticker.on('b', () => (result += 'b'));
      ticker.on('c', () => (result += 'c'));

      ticker.tick(0);
      assert.equal(result, 'ab');

      ticker.phases = ['c', 'c'];
      ticker.tick(0);
      assert.equal(result, 'abcc');
    });
  });

  describe('ticker.count()', () => {
    describe('ticker.count(phase)', () => {
      it(`should return the amount of frame callbacks for the provided phase`, () => {
        const ticker = new Ticker({ phases: ['a', 'b', 'c'] });

        ticker.on('a', () => {});
        ticker.on('b', () => {});
        ticker.on('b', () => {});
        ticker.on('c', () => {});
        ticker.on('c', () => {});
        ticker.on('c', () => {});

        assert.equal(ticker.count('a'), 1);
        assert.equal(ticker.count('b'), 2);
        assert.equal(ticker.count('c'), 3);
      });
    });

    describe('ticker.count()', () => {
      it(`should return the amount of all frame callbacks in the ticker`, () => {
        const ticker = new Ticker({ phases: ['a', 'b', 'c'] });

        ticker.on('a', () => {});
        ticker.on('b', () => {});
        ticker.on('b', () => {});
        ticker.on('c', () => {});
        ticker.on('c', () => {});
        ticker.on('c', () => {});

        assert.equal(ticker.count(), 6);
      });
    });
  });
});

describe('AutoTicker', () => {
  it(`should tick automatically by default`, async () => {
    return new Promise((resolve) => {
      const ticker = new AutoTicker({ phases: ['test'] });
      let counter = 0;
      ticker.on('test', () => {
        if (++counter === 10) {
          ticker.paused = true;
          ticker.off();
          resolve();
        }
      });
    });
  });

  describe('options', () => {
    it('uses the default options', () => {
      const ticker = new AutoTicker();
      assert.deepEqual(ticker.phases, []);
      assert.equal(ticker.dedupe, TickerDedupe.ADD);
      assert.equal(typeof ticker.getId(() => {}), 'symbol');
      assert.equal(ticker.paused, false);
      assert.equal(ticker.onDemand, false);
      ticker.paused = true;
    });

    describe('paused', () => {
      it(`should accept boolean and propagate value to ticker.paused`, () => {
        const tickerA = new AutoTicker({ paused: true });
        const tickerB = new AutoTicker({ paused: false });
        assert.equal(tickerA.paused, true);
        assert.equal(tickerB.paused, false);
        tickerB.paused = true;
      });
    });

    describe('onDemand', () => {
      it(`should accept boolean and propagate value to ticker.onDemand`, () => {
        const tickerA = new AutoTicker({ onDemand: true });
        const tickerB = new AutoTicker({ onDemand: false });
        assert.equal(tickerA.onDemand, true);
        assert.equal(tickerB.onDemand, false);
        tickerB.paused = true;
      });
    });

    describe('requestFrame', () => {
      it(`should accept a frame request function and propagate value to ticker.requestFrame`, () => {
        const requestFrame = (callback: () => void) => {
          const id = setTimeout(() => callback(), 1000);
          return () => clearTimeout(id);
        };
        const ticker = new AutoTicker({ requestFrame });
        assert.equal(ticker.requestFrame, requestFrame);
        ticker.paused = true;
      });
    });
  });

  describe('ticker.paused', () => {
    it(`should pause/resume the ticking`, async () => {
      return new Promise((resolve) => {
        const ticker = new AutoTicker({ phases: ['test'] });
        let counter = 0;
        ticker.on('test', () => {
          ++counter;

          if (ticker.paused) {
            assert.fail();
          }

          if (counter === 10) {
            ticker.paused = true;
            setTimeout(() => {
              ticker.paused = false;
            }, 200);
          }

          if (counter === 20) {
            ticker.paused = true;
            ticker.off();
            resolve();
          }
        });
      });
    });
  });

  describe('ticker.requestFrame', () => {
    it(`should call the next frame and return a function to cancel the requested frame`, async () => {
      return new Promise((resolve) => {
        let reqCount = 0;
        let cancelCount = 0;

        const requestFrame = (callback: () => void) => {
          const id = setTimeout(() => {
            ++reqCount;
            callback();
          }, 100);
          return () => {
            ++cancelCount;
            clearTimeout(id);
          };
        };

        const ticker = new AutoTicker({ phases: ['test'], requestFrame });

        ticker.on('test', () => {
          assert.equal(reqCount, 1);
          ticker.paused = true;
          assert.equal(cancelCount, 1);
          ticker.off();
          resolve();
        });
      });
    });
  });
});

describe('frame snapshots', () => {
  it('defers additions to a later phase even when that phase already has listeners', () => {
    const ticker = new Ticker({ phases: ['read', 'write'] });
    const calls: string[] = [];
    ticker.once('read', () => ticker.on('write', () => calls.push('added')));
    ticker.on('write', () => calls.push('existing'));
    ticker.tick();
    assert.deepEqual(calls, ['existing']);
    ticker.tick();
    assert.deepEqual(calls, ['existing', 'existing', 'added']);
  });

  it('keeps a replacement when a queued one-off callback runs with the same id', () => {
    const ticker = new Ticker({ phases: ['read', 'write'] });
    const calls: string[] = [];
    ticker.once('read', () => ticker.on('write', () => calls.push('new'), 'id'));
    ticker.once('write', () => calls.push('old'), 'id');
    ticker.tick();
    assert.deepEqual(calls, ['old']);
    ticker.tick();
    assert.deepEqual(calls, ['old', 'new']);
  });

  it('uses the original phase order and callbacks until the tick finishes', () => {
    const ticker = new Ticker({ phases: ['read', 'write'] });
    const calls: string[] = [];
    ticker.once('read', () => {
      ticker.off('write');
      ticker.phases = ['write', 'read'];
      ticker.on('write', () => calls.push('new'));
    });
    ticker.on('read', () => calls.push('read'));
    ticker.on('write', () => calls.push('old'));
    ticker.tick();
    ticker.tick();
    assert.deepEqual(calls, ['read', 'old', 'new', 'read']);
  });

  it('keeps the original snapshot when a phase occurs twice', () => {
    const ticker = new Ticker({ phases: ['a', 'a'] });
    const calls: string[] = [];
    ticker.once('a', () => ticker.on('a', () => calls.push('new')));
    ticker.on('a', () => calls.push('original'));
    ticker.tick();
    assert.deepEqual(calls, ['original', 'original']);
    ticker.tick();
    assert.deepEqual(calls, ['original', 'original', 'original', 'new', 'original', 'new']);
  });

  it('propagates callback errors and rejects subsequent ticks', () => {
    const ticker = new Ticker({ phases: ['a'] });
    const error = new Error('test');
    let count = 0;
    ticker.once('a', () => {
      throw error;
    });
    ticker.on('a', () => ++count);
    assert.throws(() => ticker.tick(), error);
    assert.throws(() => ticker.tick(), /previous tick has finished/);
    assert.equal(count, 0);
  });
});

function createFrames() {
  const pending = new Set<(time: number) => void>();
  return {
    pending,
    request(callback: (time: number) => void) {
      const frame = (time: number) => callback(time);
      pending.add(frame);
      return () => pending.delete(frame);
    },
    advance(time: number) {
      for (const frame of [...pending]) {
        if (pending.delete(frame)) frame(time);
      }
    },
  };
}

describe('frame scheduling', () => {
  it('requests one trailing frame after the last on-demand callback, then goes idle', () => {
    const frames = createFrames();
    const ticker = new AutoTicker({
      phases: ['paint'],
      onDemand: true,
      requestFrame: frames.request,
    });
    const times: number[] = [];
    assert.equal(frames.pending.size, 0);
    ticker.once('paint', (time) => {
      assert.equal(frames.pending.size, 1);
      times.push(time);
    });
    frames.advance(1);
    assert.deepEqual(times, [1]);
    frames.advance(2);
    assert.equal(frames.pending.size, 0);
    ticker.once('paint', (time) => times.push(time));
    frames.advance(3);
    assert.deepEqual(times, [1, 3]);
    ticker.paused = true;
  });

  it('continues the batch and the next frame when a callback handles an error', () => {
    const frames = createFrames();
    const ticker = new AutoTicker({ phases: ['read', 'write'], requestFrame: frames.request });
    const writes: number[] = [];
    ticker.once('read', () => {
      assert.throws(() => ticker.tick(0), /previous tick has finished/);
    });
    ticker.on('write', (time) => writes.push(time));
    frames.advance(1);
    frames.advance(2);
    assert.deepEqual(writes, [1, 2]);
    assert.isFalse(ticker.paused);
    ticker.paused = true;
  });

  it('does not request an empty frame when an idle on-demand ticker resumes', () => {
    const frames = createFrames();
    const ticker = new AutoTicker({ paused: true, onDemand: true, requestFrame: frames.request });
    ticker.paused = false;
    assert.equal(frames.pending.size, 0);
  });

  it('releases the frame before running a provider’s cancellation callback', () => {
    let calls = 0;
    const ticker = new AutoTicker({
      requestFrame: () => () => {
        if (++calls === 1) ticker.paused = true;
      },
    });
    ticker.paused = true;
    assert.equal(calls, 1);
  });

  it('cancels the next frame when a callback pauses the ticker after a manual tick', () => {
    const frames = createFrames();
    const ticker = new AutoTicker({ phases: ['paint'], requestFrame: frames.request });
    ticker.once('paint', () => {
      ticker.paused = true;
    });
    ticker.tick(1);
    assert.equal(frames.pending.size, 0);
  });

  for (const onDemand of [false, true]) {
    for (const manual of [false, true]) {
      it(`pauses on a callback error with onDemand=${onDemand}, manual=${manual}`, () => {
        const frames = createFrames();
        const ticker = new AutoTicker({
          phases: ['read', 'paint'],
          onDemand,
          requestFrame: frames.request,
        });
        const error = new Error('read failed');
        ticker.once('read', () => {
          throw error;
        });
        ticker.on('paint', () => assert.fail());

        assert.equal(frames.pending.size, 1);
        assert.throws(() => (manual ? ticker.tick(1) : frames.advance(1)), error);
        assert.equal(frames.pending.size, 0);
        ticker.once('paint', () => assert.fail());
        assert.equal(frames.pending.size, 0);
        assert.isTrue(ticker.paused);
        ticker.off();
        assert.throws(() => ticker.tick(2), /previous tick has finished/);
      });
    }

    it(`keeps a single frame when ticking manually with onDemand=${onDemand}`, () => {
      const frames = createFrames();
      const ticker = new AutoTicker({ phases: ['paint'], onDemand, requestFrame: frames.request });
      const times: number[] = [];
      ticker.on('paint', (time) => times.push(time));
      ticker.tick(1);
      ticker.tick(2);
      assert.equal(frames.pending.size, 1);
      frames.advance(3);
      assert.deepEqual(times, [1, 2, 3]);
      ticker.off();
      frames.advance(4);
      assert.equal(frames.pending.size, onDemand ? 0 : 1);
      ticker.paused = true;
      assert.equal(frames.pending.size, 0);
    });
  }

  it('switches frame providers without leaving a callback on the previous one', () => {
    const first = createFrames();
    const second = createFrames();
    const ticker = new AutoTicker({ phases: ['paint'], requestFrame: first.request });
    const times: number[] = [];
    ticker.on('paint', (time) => times.push(time));
    ticker.requestFrame = second.request;
    assert.equal(first.pending.size, 0);
    first.advance(1);
    second.advance(2);
    assert.deepEqual(times, [2]);
    ticker.paused = true;
    assert.equal(second.pending.size, 0);
  });

  it('wakes an idle on-demand ticker when a previous phase list is reassigned', () => {
    const frames = createFrames();
    const phases = ['paint'] as const;
    const ticker = new AutoTicker({ phases, onDemand: true, requestFrame: frames.request });
    let count = 0;
    ticker.phases = [];
    ticker.on('paint', () => ++count);
    assert.equal(frames.pending.size, 1);
    frames.advance(1);
    assert.equal(count, 0);
    assert.equal(frames.pending.size, 0);
    ticker.phases = phases;
    assert.strictEqual(ticker.phases, phases);
    frames.advance(2);
    assert.equal(count, 1);
    ticker.paused = true;
  });
});

describe('frame providers', () => {
  it('cancels a request and delivers a timestamp to the next callback', async () => {
    const request = createRequestFrame();
    let called = false;
    const cancel = request(() => {
      called = true;
    });
    cancel();

    const time = await new Promise<number>((resolve) => request(resolve));
    assert.isFinite(time);
    assert.isFalse(called);
  });

  if (typeof requestAnimationFrame === 'undefined') {
    it('uses the requested frame interval for the timer fallback', () => {
      const original = globalThis.setTimeout;
      let delay: number | undefined;
      try {
        globalThis.setTimeout = (_, ms) => {
          delay = ms;
          return 0;
        };
        createRequestFrame(40)(() => {});
        assert.equal(delay, 25);
      } finally {
        globalThis.setTimeout = original;
      }
    });
  }

  it('forwards the XR timestamp and frame and cancels through the session', () => {
    const frame = {} as XRFrame;
    let pending: XRFrameRequestCallback;
    let cancelled: number | undefined;
    const session = {
      requestAnimationFrame(callback) {
        assert.strictEqual(this, session);
        pending = callback;
        return 0;
      },
      cancelAnimationFrame(id) {
        assert.strictEqual(this, session);
        cancelled = id;
      },
    } as XRSession;

    const request = createXrRequestFrame(session);
    const cancel = request(() => assert.fail());
    cancel();
    assert.equal(cancelled, 0);

    const calls: unknown[] = [];
    request((time, xrFrame) => calls.push(time, xrFrame));
    pending!(42, frame);
    assert.equal(calls[0], 42);
    assert.strictEqual(calls[1], frame);
  });
});
