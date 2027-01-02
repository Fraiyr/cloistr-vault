/** Vault's sign-out says whose session to end, and ends nobody else's. */
import { endSignerSession } from './signerSession';

const shared = vi.hoisted(() => vi.fn(async (..._args: any[]) => true));
vi.mock('@cloistr/ui', () => ({ endSignerSession: shared }));
beforeEach(() => shared.mockClear());

it('names the person and all their keys', async () => {
  await endSignerSession('https://signer.test', 'aa', ['aa', 'bb']);
  expect(shared.mock.calls).toEqual([['https://signer.test', 'aa', ['aa', 'bb']]]);
});

it.each([undefined, null, ''])('asks nothing for an account without a key (%s)', async (account) => {
  await endSignerSession('https://signer.test', account);
  expect(shared).not.toHaveBeenCalled();
});
