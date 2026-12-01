import { createHmac } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import {
  sendCodeStorageEvent,
  TapServerError,
  type CodeStorageEvent,
} from '../../src/server';

const callbackUrl =
  'https://api.tappify.test/extensions/hooks/git-ext/ins_1/code-storage';
const options = { callbackUrl, secret: 'install-secret' };
const repository = { externalId: '42', owner: 'acme', name: 'app' };
const base = {
  deliveryId: 'delivery-1',
  receivedAt: '2026-11-30T10:00:00.000Z',
};
const sha = 'a'.repeat(40);

const valid: CodeStorageEvent[] = [
  {
    ...base,
    kind: 'push',
    repository,
    ref: 'refs/heads/main',
    beforeSha: null,
    afterSha: sha,
    deleted: false,
    headCommit: { message: 'Ship it', author: 'Ada' },
  },
  {
    ...base,
    kind: 'pull_request',
    repository,
    number: 7,
    state: 'closed',
    draft: false,
    merged: true,
    mergeCommitSha: sha,
    headSha: sha,
    updatedAt: '2026-11-30T09:59:00.000Z',
  },
  { ...base, kind: 'checks_changed', repository, headSha: sha },
  { ...base, kind: 'repository_access_changed' },
  { ...base, kind: 'installation_removed' },
];

function accepting() {
  return vi
    .fn<typeof fetch>()
    .mockResolvedValue(new Response(null, { status: 202 }));
}

describe('sendCodeStorageEvent', () => {
  it.each(valid)('posts a valid $kind event unchanged', async event => {
    const transport = accepting();
    await sendCodeStorageEvent(event, { ...options, fetch: transport });

    expect(transport).toHaveBeenCalledOnce();
    const [url, init] = transport.mock.calls[0];
    expect(url).toBe(callbackUrl);
    expect(init?.method).toBe('POST');
    expect(JSON.parse(init?.body as string)).toEqual(event);
    expect(new Headers(init?.headers).get('content-type')).toBe(
      'application/json',
    );
  });

  it('signs the exact body it sends', async () => {
    const transport = accepting();
    await sendCodeStorageEvent(valid[0], { ...options, fetch: transport });

    const [, init] = transport.mock.calls[0];
    const sent = init?.body as string;
    expect(sent).toBe(JSON.stringify(valid[0]));
    expect(new Headers(init?.headers).get('x-tappify-signature')).toBe(
      createHmac('sha256', 'install-secret').update(sent, 'utf8').digest('hex'),
    );
  });

  it.each<[string, Record<string, unknown>]>([
    ['an unknown kind', { ...base, kind: 'tag_created' }],
    ['a push without a repository', { ...valid[0], repository: undefined }],
    ['a short sha', { ...valid[0], afterSha: 'abc123' }],
    ['a pull request number of 0', { ...valid[1], number: 0 }],
    ['an empty delivery id', { ...valid[2], deliveryId: '' }],
    [
      'a receivedAt that is not an instant',
      { ...valid[3], receivedAt: 'today' },
    ],
    [
      'a field the kind does not carry',
      { ...valid[4], ref: 'refs/heads/main' },
    ],
    [
      'a provider slug, which Tappify sets itself',
      { ...valid[2], providerSlug: 'github' },
    ],
  ])('refuses %s before any network call', async (_label, event) => {
    const transport = accepting();

    await expect(
      sendCodeStorageEvent(event as CodeStorageEvent, {
        ...options,
        fetch: transport,
      }),
    ).rejects.toThrow(TypeError);
    expect(transport).not.toHaveBeenCalled();
  });

  it('refuses a missing callback url before any network call', async () => {
    const transport = accepting();

    await expect(
      sendCodeStorageEvent(valid[0], {
        callbackUrl: '',
        secret: 'install-secret',
        fetch: transport,
      }),
    ).rejects.toThrow(TypeError);
    expect(transport).not.toHaveBeenCalled();
  });

  it('throws TAP_WEBHOOK_REJECTED with the status and code Tappify answered', async () => {
    const transport = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        new Response(
          JSON.stringify({ error: { code: 'INVALID_INPUT', message: 'No.' } }),
          { status: 400, headers: { 'content-type': 'application/json' } },
        ),
      );

    const sent = sendCodeStorageEvent(valid[3], {
      ...options,
      fetch: transport,
    });

    await expect(sent).rejects.toBeInstanceOf(TapServerError);
    await expect(sent).rejects.toMatchObject({
      code: 'TAP_WEBHOOK_REJECTED',
      status: 400,
      message: expect.stringContaining('INVALID_INPUT'),
    });
  });
});
