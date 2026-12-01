import { z } from 'zod';
import { TapServerError } from '../client/errors';
import { SERVER_ERROR_CODES } from './codes';
import { signWebhook } from './events';
import { readRecord, readText } from './wire';

const sha = z.string().regex(/^[0-9a-f]{40}([0-9a-f]{24})?$/);
const instant = z.iso.datetime({ offset: true });
const text = z.string().min(1).max(1000);

const repository = z
  .object({ externalId: text, owner: text, name: text })
  .strict();

const base = {
  deliveryId: z.string().min(1).max(255),
  receivedAt: instant,
};

const codeStorageEventSchema = z.discriminatedUnion('kind', [
  z
    .object({
      ...base,
      kind: z.literal('push'),
      repository,
      ref: text,
      beforeSha: sha.nullable(),
      afterSha: sha,
      deleted: z.boolean(),
      headCommit: z
        .object({
          message: z.string().max(65_536).nullable(),
          author: z.string().max(1000).nullable(),
        })
        .strict()
        .nullable(),
    })
    .strict(),
  z
    .object({
      ...base,
      kind: z.literal('pull_request'),
      repository,
      number: z.number().int().positive(),
      state: z.enum(['open', 'closed']),
      draft: z.boolean(),
      merged: z.boolean(),
      mergeCommitSha: sha.nullable(),
      headSha: sha,
      updatedAt: instant,
    })
    .strict(),
  z
    .object({
      ...base,
      kind: z.literal('checks_changed'),
      repository,
      headSha: sha,
    })
    .strict(),
  z.object({ ...base, kind: z.literal('repository_access_changed') }).strict(),
  z.object({ ...base, kind: z.literal('installation_removed') }).strict(),
]);

/**
 * One repository event, as a code storage extension posts it to Tappify.
 *
 * @remarks
 * `deliveryId` is the provider's own delivery id, reused on every retry, and is
 * what Tappify deduplicates on. Tappify adds the provider and the installation
 * from the install the callback URL belongs to, so the event names neither.
 */
export type CodeStorageEvent = z.infer<typeof codeStorageEventSchema>;

/** Where and how `sendCodeStorageEvent` posts. */
export interface SendCodeStorageEventOptions {
  /** The install's code storage callback URL, as Tappify gave it to your server. */
  callbackUrl: string;
  /** The install's signing secret for repository events. */
  secret: string;
  /** A transport for tests or a proxy; defaults to global fetch. */
  fetch?: typeof fetch;
}

/**
 * Sends one repository event to Tappify for an install.
 *
 * @remarks
 * Map the provider's webhook to a `CodeStorageEvent` first: one event per changed
 * ref, with the provider's delivery id. An event that does not match the schema
 * throws a `TypeError` before anything is sent. The exact serialised body is
 * signed with HMAC-SHA-256 as `X-Tappify-Signature`. A refusal from Tappify
 * throws a `TapServerError` with `TAP_WEBHOOK_REJECTED` and Tappify's status, so
 * your webhook route can answer the provider with a status that makes it retry.
 */
export async function sendCodeStorageEvent(
  event: CodeStorageEvent,
  options: SendCodeStorageEventOptions,
): Promise<void> {
  const parsed = codeStorageEventSchema.safeParse(event);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new TypeError(
      `Invalid code storage event at ${issue.path.join('.') || 'the root'}: ${issue.message}`,
    );
  }
  if (options.callbackUrl.trim() === '') {
    throw new TypeError(
      'A code storage event needs the callbackUrl Tappify gave your server for this install.',
    );
  }

  const body = JSON.stringify(event);
  const signature = await signWebhook(options.secret, body);
  const response = await (options.fetch ?? fetch)(options.callbackUrl, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-tappify-signature': signature,
    },
    body,
  });

  if (!response.ok) {
    let rejection: string | null = null;
    try {
      rejection = readText(readRecord(await response.json(), 'error'), 'code');
    } catch {
      // Proxies may return a non-JSON rejection body.
    }
    throw new TapServerError(
      SERVER_ERROR_CODES.WEBHOOK_REJECTED,
      `Tappify answered ${String(response.status)}${rejection === null ? '' : ` (${rejection})`} for code storage event ${event.kind}. Check the install's callback URL and signing secret.`,
      response.status,
    );
  }
}
