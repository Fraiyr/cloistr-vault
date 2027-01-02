/**
 * vault-core R24: a copied secret is cleared after 30 s only if the clipboard
 * still holds it; never claimed cleared unless it was.
 */
import { copySecret, CLEAR_AFTER_MS, type ClipboardEnv } from './clipboard';

function fakeEnv(opts: { focused?: boolean; readRefused?: boolean; clearRefused?: boolean } = {}) {
  let content = 'something earlier';
  let focused = opts.focused ?? true;
  const timers: (() => void)[] = [];
  const focusFns: (() => void)[] = [];
  const reads = { count: 0 };
  const env: ClipboardEnv = {
    clipboard: {
      writeText: async (t: string) => {
        if (t === '' && opts.clearRefused) throw new Error('NotAllowedError');
        content = t;
      },
      readText: async () => {
        reads.count++;
        if (opts.readRefused) throw new Error('NotAllowedError');
        return content;
      },
    },
    hasFocus: () => focused,
    onFocusOnce: (fn) => { focusFns.push(fn); },
    setTimer: (fn, ms) => { expect(ms).toBe(CLEAR_AFTER_MS); timers.push(fn); },
  };
  const settle = () => new Promise((r) => setTimeout(r, 0));
  return {
    env,
    reads,
    get content() { return content; },
    set content(v: string) { content = v; },
    /** Runs the oldest timer still waiting. */
    async fire() { timers.shift()!(); await settle(); },
    async focus() { focused = true; focusFns.splice(0).forEach((f) => f()); await settle(); },
  };
}

it('clears the secret after 30 s and says so', async () => {
  const f = fakeEnv();
  const info = vi.fn();
  await copySecret('s3cret', 'password', { info }, f.env);
  expect(f.content).toBe('s3cret');
  await f.fire();
  expect(f.content).toBe('');
  expect(info).toHaveBeenCalledWith('Clipboard cleared');
});

it('without focus at 30 s, waits for focus and then clears', async () => {
  const f = fakeEnv({ focused: false });
  const info = vi.fn();
  await copySecret('s3cret', 'password', { info }, f.env);
  await f.fire();
  expect(f.reads.count).toBe(0);
  expect(f.content).toBe('s3cret');
  expect(info).not.toHaveBeenCalled();
  await f.focus();
  expect(f.content).toBe('');
  expect(info).toHaveBeenCalledWith('Clipboard cleared');
});

it('leaves the clipboard alone if something else was copied since', async () => {
  const f = fakeEnv();
  const info = vi.fn();
  await copySecret('s3cret', 'password', { info }, f.env);
  f.content = 'copied later';
  await f.fire();
  expect(f.content).toBe('copied later');
  expect(info).not.toHaveBeenCalled();
});

it('when the clipboard cannot be read, leaves it and says the secret may still be there', async () => {
  const f = fakeEnv({ readRefused: true });
  const info = vi.fn();
  await copySecret('s3cret', 'password', { info }, f.env);
  await f.fire();
  expect(f.content).toBe('s3cret');
  expect(info).toHaveBeenCalledWith('The password may still be on your clipboard');
  expect(info).not.toHaveBeenCalledWith('Clipboard cleared');
});

it('never claims it cleared when clearing is refused', async () => {
  const f = fakeEnv({ clearRefused: true });
  const info = vi.fn();
  await copySecret('123456', 'code', { info }, f.env);
  await f.fire();
  expect(info).toHaveBeenCalledWith('The code is still on your clipboard');
  expect(info).not.toHaveBeenCalledWith('Clipboard cleared');
});

it('the same secret copied twice is cleared by the second timer, not the first', async () => {
  const f = fakeEnv();
  const info = vi.fn();
  await copySecret('s3cret', 'password', { info }, f.env);
  await copySecret('s3cret', 'password', { info }, f.env);
  await f.fire();
  expect(f.content).toBe('s3cret');
  expect(info).not.toHaveBeenCalled();
  await f.fire();
  expect(f.content).toBe('');
  expect(info).toHaveBeenCalledTimes(1);
});

it('copied again while the first clear waits for focus: coming back does not clear it early', async () => {
  const f = fakeEnv({ focused: false });
  const info = vi.fn();
  await copySecret('s3cret', 'password', { info }, f.env);
  await f.fire();
  await copySecret('s3cret', 'password', { info }, f.env);
  await f.focus();
  expect(f.content).toBe('s3cret');
  await f.fire();
  expect(f.content).toBe('');
});
