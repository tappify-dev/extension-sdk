import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  CODE_STORAGE_ERROR_CODES,
  TapServerError,
  type TappifyHandlerOptions,
} from '../../src/server';
import {
  createTestClient,
  signedCodeStorageEventRequest,
} from '../../src/testing/server';

const installation = { externalId: 'group-9' };
const repository = {
  externalId: '42',
  owner: 'acme',
  name: 'app',
  url: 'https://git.example.com/acme/app',
};

const handlerOptions: TappifyHandlerOptions = {
  extensionId: 'example-git',
  codeStorage: {
    branchTip: request => ({
      sha: request.input.branch === 'main' ? 'a'.repeat(40) : null,
    }),
    readFile: () => {
      throw new TapServerError(
        CODE_STORAGE_ERROR_CODES.RATE_LIMITED,
        'Slow down.',
        429,
        { retryAfterSeconds: 30 },
      );
    },
  },
};

describe('createTestClient().codeStorage', () => {
  const client = createTestClient(handlerOptions, { scopes: ['code:read'] });

  it('calls one code storage operation the way Tappify does', async () => {
    await expect(
      client.codeStorage('branchTip', {
        installation,
        repository,
        branch: 'main',
      }),
    ).resolves.toEqual({ sha: 'a'.repeat(40) });
  });

  it('rejects with the code and retry time the server answered', async () => {
    const answer = client.codeStorage('readFile', {
      installation,
      repository,
      path: 'README.md',
      ref: 'main',
      maxBytes: 1024,
    });

    await expect(answer).rejects.toBeInstanceOf(TapServerError);
    await expect(answer).rejects.toMatchObject({
      code: 'rate_limited',
      status: 429,
      retryAfterSeconds: 30,
    });
  });
});

describe('signedCodeStorageEventRequest', () => {
  it('builds the signed request sendCodeStorageEvent would post', async () => {
    const event = {
      deliveryId: 'delivery-1',
      receivedAt: '2026-11-30T10:00:00.000Z',
      kind: 'installation_removed' as const,
    };
    const request = await signedCodeStorageEventRequest(event, {
      callbackUrl: 'https://api.tappify.test/hooks/code-storage',
      secret: 'install-secret',
    });
    const body = await request.text();

    expect(request.url).toBe('https://api.tappify.test/hooks/code-storage');
    expect(JSON.parse(body)).toEqual(event);
    expect(request.headers.get('x-tappify-signature')).toBe(
      createHmac('sha256', 'install-secret').update(body, 'utf8').digest('hex'),
    );
  });
});
