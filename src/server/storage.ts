import { TapServerError } from '../client/errors';
import { SERVER_ERROR_CODES } from './codes';
import { readText, readUnknown } from './wire';

/**
 * The `storage` object a route handler receives, which reaches the documents of
 * the install the call was made for.
 *
 * @remarks
 * It reads and writes the same id-keyed collections `tap.storage.<name>` does in
 * the browser, for the project the call names, and needs the `storage:write`
 * scope. `list` and `get` work in every handler. `put` and `delete` work only in
 * an action handler, while Tappify waits for the action the owner approved; in a
 * tool, an event or any other handler they reject with `TAP_STORAGE_REJECTED`.
 * The access lasts as long as the call's install token, five minutes, so use it
 * while you handle the call and not afterwards.
 */
export interface TappifyStorage {
  /** The handle for one id-keyed collection the manifest declares. */
  collection<T = Record<string, unknown>>(name: string): TappifyCollection<T>;
}

/** One id-keyed collection, as `request.storage.collection(name)` returns it. */
export interface TappifyCollection<T> {
  /** Pass the `cursor` a previous page answered with to read the next one. */
  list(options?: {
    limit?: number;
    cursor?: string;
  }): Promise<{ items: (T & { id: string })[]; cursor?: string }>;
  /** Resolves to `null` when the collection holds no document under that id. */
  get(id: string): Promise<T | null>;
  /** Writes the document under that id, replacing any document already there. */
  put(id: string, document: T): Promise<void>;
  /** Resolves whether or not a document was there to remove. */
  delete(id: string): Promise<void>;
}

interface StorageTarget {
  baseUrl: string;
  installId: string;
  token: string;
  fetch: typeof fetch;
}

async function readJson(response: Response): Promise<unknown> {
  const text = await response.text();
  if (text === '') return null;

  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

async function call(
  target: StorageTarget,
  method: string,
  path: string,
  body?: unknown,
): Promise<unknown> {
  const response = await target.fetch(
    `${target.baseUrl}/api/v1/extensions/installs/${target.installId}/server/storage/${path}`,
    {
      method,
      headers: {
        authorization: `Bearer ${target.token}`,
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    },
  );

  const payload = await readJson(response);

  if (!response.ok) {
    const code = readText(payload, 'errorCode');
    const reason = readText(payload, 'message');
    throw new TapServerError(
      SERVER_ERROR_CODES.STORAGE_REJECTED,
      `Tappify answered ${String(response.status)}${code === null ? '' : ` (${code})`} for a storage call${reason === null ? '.' : `: ${reason}`} Reads need the storage:write scope and a declared collection; writes also need an action handler, while the approved action is running.`,
      response.status,
    );
  }

  return payload;
}

function segment(value: string): string {
  return encodeURIComponent(value);
}

export function createStorage(target: StorageTarget): TappifyStorage {
  return {
    collection<T>(name: string): TappifyCollection<T> {
      const base = segment(name);

      return {
        async list(options = {}) {
          const query = new URLSearchParams();
          if (options.limit !== undefined) {
            query.set('limit', String(options.limit));
          }
          if (options.cursor !== undefined) query.set('cursor', options.cursor);
          const suffix = query.size === 0 ? '' : `?${query.toString()}`;

          const page = await call(target, 'GET', `${base}${suffix}`);
          const rows = readUnknown(page, 'items');
          const cursor = readText(page, 'cursor');

          return {
            items: (Array.isArray(rows) ? rows : []).map(row => ({
              ...(readUnknown(row, 'data') as T),
              id: readText(row, 'id') ?? '',
            })),
            ...(cursor === null ? {} : { cursor }),
          };
        },
        async get(id) {
          const row = await call(target, 'GET', `${base}/${segment(id)}`);
          return row === null ? null : (readUnknown(row, 'data') as T);
        },
        async put(id, document) {
          await call(target, 'PUT', `${base}/${segment(id)}`, document);
        },
        async delete(id) {
          await call(target, 'DELETE', `${base}/${segment(id)}`);
        },
      };
    },
  };
}
