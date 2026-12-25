// opf#1865: the clock of one slide that moves on by time. It counts only while the show runs: a blank screen, a paused show or a hidden
// page stops it, and it goes on from where it was. `now` and the timers are the window's, so tests can drive them.
export function createSlideClock({ now = () => performance.now(), setTimeout: later = globalThis.setTimeout, clearTimeout: cancel = globalThis.clearTimeout } = {}) {
  let timer, length = 0, spent = 0, since, done;
  const holds = new Set();
  const elapsed = () => Math.min(length, spent + (since === undefined ? 0 : now() - since));
  const halt = () => { if (since !== undefined) { spent = elapsed(); since = undefined; } cancel(timer); timer = undefined; };
  const run = () => {
    if (!done || holds.size || since !== undefined) return;
    since = now();
    timer = later(() => { const finish = done; halt(); spent = length; done = undefined; finish(); }, Math.max(0, length - spent));
  };
  return {
    /** Start counting `milliseconds`, then call `finish` once. Replaces a count that is under way. */
    start(milliseconds, finish) { halt(); length = milliseconds; spent = 0; done = finish; run(); },
    /** Forget the count: nothing moves on by time until the next `start`. */
    stop() { halt(); done = undefined; length = 0; spent = 0; },
    /** Stop counting for a named reason; the clock runs again when every reason is released. */
    hold(reason) { holds.add(reason); halt(); },
    release(reason) { holds.delete(reason); run(); },
    get active() { return done !== undefined; },
    get running() { return since !== undefined; },
    /** 0 to 1. */
    get progress() { return length ? elapsed() / length : 0; },
    get remaining() { return Math.max(0, length - elapsed()); },
  };
}
