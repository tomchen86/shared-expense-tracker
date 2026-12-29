import { providerKey } from '../../src/accounts/provider-keys';
import type { AppEnv } from '../../src/app';

// The lookup of a provider's key, where a request to the API on Node shows nothing.

const RSA_KEY = { kty: 'RSA', kid: 'KEY1', n: 'AQAB', e: 'AQAB' };

let time = 1794983520000;
const env = {
  now: () => time,
  usage: { afterAnswer: () => undefined },
} as unknown as AppEnv['Bindings'];

// Nothing that an earlier test got is still good.
beforeEach(() => {
  time += 3_600_000;
});
afterEach(() => jest.restoreAllMocks());

// On Workers, what a request waits for has no end when the request is cut off.
test('a request to a provider that never ends holds up later sign-ins for a minute at most', async () => {
  const asked = jest
    .spyOn(globalThis, 'fetch')
    .mockReturnValueOnce(new Promise(() => undefined))
    .mockResolvedValueOnce(Response.json({ keys: [RSA_KEY] }));

  void providerKey(env, 'apple', 'KEY1');
  time += 60_000;

  await expect(providerKey(env, 'apple', 'KEY1')).resolves.toMatchObject({
    kty: 'RSA',
  });
  expect(asked).toHaveBeenCalledTimes(2);
});

test.each([
  ['a key of another kind that names no algorithm', { kty: 'EC', kid: 'KEY1' }],
  ['a key without an ID', { ...RSA_KEY, kid: undefined }],
])('a list that has only %s is no key list', async (_, key) => {
  jest
    .spyOn(globalThis, 'fetch')
    .mockResolvedValue(Response.json({ keys: [key] }));

  await expect(providerKey(env, 'apple', 'KEY1')).resolves.toBe('unavailable');
});
