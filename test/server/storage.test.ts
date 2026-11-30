import { describe, expect, it, vi } from 'vitest';
import { SERVER_ERROR_CODES } from '../../src/server/codes';
import { createStorage } from '../../src/server/storage';

interface Deck {
  title: string;
}

function storageWith(response: Response) {
  const send = vi.fn<typeof fetch>().mockResolvedValue(response);
  const storage = createStorage({
    baseUrl: 'https://api.staging.example',
    installId: 'ins_1',
    token: 'tok',
    fetch: send,
  });

  return { send, decks: storage.collection<Deck>('decks') };
}

const answer = (body: unknown, status = 200): Response =>
  new Response(body === undefined ? null : JSON.stringify(body), { status });

describe('request.storage', () => {
  it('lists a collection with the call token and flattens each document', async () => {
    const { send, decks } = storageWith(
      answer({
        items: [{ id: 'd1', collection: 'decks', data: { title: 'Seed' } }],
        cursor: 'd1',
      }),
    );

    expect(await decks.list({ limit: 1 })).toEqual({
      items: [{ id: 'd1', title: 'Seed' }],
      cursor: 'd1',
    });
    expect(send).toHaveBeenCalledWith(
      'https://api.staging.example/api/v1/extensions/installs/ins_1/server/storage/decks?limit=1',
      { method: 'GET', headers: { authorization: 'Bearer tok' } },
    );
  });

  it('reads one document, and null when there is none', async () => {
    const found = storageWith(answer({ id: 'd1', data: { title: 'Seed' } }));
    expect(await found.decks.get('d1')).toEqual({ title: 'Seed' });

    const missing = storageWith(answer(undefined));
    expect(await missing.decks.get('d2')).toBeNull();
  });

  it('puts the document as the body', async () => {
    const { send, decks } = storageWith(answer({ id: 'd 1' }));

    await decks.put('d 1', { title: 'Series A' });

    expect(send).toHaveBeenCalledWith(
      'https://api.staging.example/api/v1/extensions/installs/ins_1/server/storage/decks/d%201',
      {
        method: 'PUT',
        headers: {
          authorization: 'Bearer tok',
          'content-type': 'application/json',
        },
        body: '{"title":"Series A"}',
      },
    );
  });

  it('rejects with TAP_STORAGE_REJECTED and Tappify’s reason', async () => {
    const { decks } = storageWith(
      answer(
        {
          errorCode: 'STORAGE_WRITE_NOT_APPROVED',
          message: 'A server may write storage only in an approved action.',
        },
        403,
      ),
    );

    await expect(decks.put('d1', { title: 'x' })).rejects.toMatchObject({
      code: SERVER_ERROR_CODES.STORAGE_REJECTED,
      status: 403,
      message: expect.stringContaining('STORAGE_WRITE_NOT_APPROVED'),
    });
  });
});
