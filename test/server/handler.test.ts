import { exportJWK, generateKeyPair, SignJWT, type JSONWebKeySet } from 'jose';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { TapServerError } from '../../src/client/errors';
import {
  CODE_STORAGE_OPERATIONS,
  type CodeStorageOperation,
} from '../../src/manifest/constants';
import { CHAT_ERROR_CODES } from '../../src/server/chat';
import { CODE_STORAGE_ERROR_CODES } from '../../src/server/code-storage';
import { SERVER_ERROR_CODES } from '../../src/server/codes';
import { fieldRejected } from '../../src/server/fields';
import { createTappifyHandler } from '../../src/server/handler';
import type {
  MetricsInput,
  MetricsResponse,
  TappifyHandlerOptions,
  TappifyRouteHandler,
} from '../../src/server/types';

let jwks: JSONWebKeySet;
let sign: (claims?: Record<string, unknown>) => Promise<string>;

beforeAll(async () => {
  const { privateKey, publicKey } = await generateKeyPair('RS256', {
    extractable: true,
  });
  const publicJwk = await exportJWK(publicKey);
  publicJwk.kid = 'test';
  publicJwk.alg = 'RS256';
  jwks = { keys: [publicJwk] };

  sign = (claims = {}) =>
    new SignJWT({
      installId: 'ins_1',
      extensionId: 'starter',
      projectId: 'prj_1',
      organizationId: 'org_1',
      scopes: ['ui:render'],
      ...claims,
    })
      .setProtectedHeader({ alg: 'RS256', kid: 'test' })
      .setAudience('ext:starter')
      .setIssuedAt()
      .setExpirationTime('5m')
      .sign(privateKey);
});

function body(input: unknown = {}, event?: unknown): string {
  return JSON.stringify({
    install: {
      id: 'ins_1',
      extensionId: 'starter',
      projectId: 'prj_1',
      organizationId: 'org_1',
    },
    context: {
      projectId: 'prj_1',
      platform: 'all',
      from: '2026-08-01',
      to: '2026-09-01',
      filters: {
        range: { from: '2026-08-01', to: '2026-09-01', preset: '30d' },
        platform: 'all',
        country: 'all',
      },
    },
    input,
    credentials: { apiKey: 'k' },
    documents: { settings: { refreshMinutes: 15 } },
    event,
  });
}

async function call(
  options: Partial<TappifyHandlerOptions>,
  path: string,
  init: RequestInit = {},
  withToken = true,
): Promise<Response> {
  const handler = createTappifyHandler({
    extensionId: 'starter',
    jwks,
    ...options,
  });

  const headers = new Headers(init.headers);
  headers.set('content-type', 'application/json');
  headers.set('x-tappify-event-id', 'evt_1');
  if (withToken) headers.set('authorization', `Bearer ${await sign()}`);

  return handler(
    new Request(`https://api.funnel-lab.dev${path}`, { ...init, headers }),
  );
}

describe('createTappifyHandler', () => {
  it.each([
    'configure',
    'maintain',
    'list_containers',
    'describe_container',
    'create',
    'attach',
    'comment',
    'set_status',
    'hydrate_event',
    'disconnect',
    'status',
    'resolve',
  ])(
    'routes work/%s with the generic authenticated envelope',
    async operation => {
      const response = await call(
        {
          work: {
            [operation]: (request: Parameters<TappifyRouteHandler>[0]) => ({
              operation,
              input: request.input,
              install: request.install,
              context: request.context,
              credentials: request.credentials,
              documents: request.documents,
              eventId: request.eventId,
            }),
          },
        },
        `/tappify/work/${operation}`,
        { method: 'POST', body: body({ marker: operation }) },
      );
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({
        operation,
        input: { marker: operation },
        install: { id: 'ins_1', organizationId: 'org_1' },
        context: { projectId: 'prj_1', filters: { country: 'all' } },
        credentials: { apiKey: 'k' },
        documents: { settings: { refreshMinutes: 15 } },
        eventId: 'evt_1',
      });
    },
  );

  it('rejects unknown and unregistered work operations', async () => {
    for (const operation of ['archive', 'configure', 'maintain']) {
      const undeclared: string = 'archive';
      const response = await call(
        { work: { [undeclared]: () => ({ shouldNotRun: true }) } },
        `/tappify/work/${operation}`,
        { method: 'POST', body: body() },
      );
      expect(response.status).toBe(404);
      expect(await response.json()).toMatchObject({
        error: { code: SERVER_ERROR_CODES.HANDLER_MISSING },
      });
    }
  });

  it.each(['list_accounts', 'sync', 'apply_change'])(
    'routes ads/%s with the generic authenticated envelope',
    async operation => {
      const response = await call(
        {
          ads: {
            [operation]: (request: Parameters<TappifyRouteHandler>[0]) => ({
              operation,
              input: request.input,
              install: request.install,
              context: request.context,
              credentials: request.credentials,
              documents: request.documents,
              eventId: request.eventId,
            }),
          },
        },
        `/tappify/ads/${operation}`,
        { method: 'POST', body: body({ marker: operation }) },
      );
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({
        operation,
        input: { marker: operation },
        install: { id: 'ins_1', organizationId: 'org_1' },
        context: { projectId: 'prj_1', filters: { country: 'all' } },
        credentials: { apiKey: 'k' },
        documents: { settings: { refreshMinutes: 15 } },
        eventId: 'evt_1',
      });
    },
  );

  it('rejects unknown and unregistered ads operations', async () => {
    const smuggled = vi.fn(() => ({ shouldNotRun: true }));
    for (const operation of ['refund', 'sync']) {
      const undeclared: string = 'refund';
      const response = await call(
        { ads: { [undeclared]: smuggled } },
        `/tappify/ads/${operation}`,
        { method: 'POST', body: body() },
      );
      expect(response.status).toBe(404);
      expect(await response.json()).toMatchObject({
        error: { code: SERVER_ERROR_CODES.HANDLER_MISSING },
      });
    }
    expect(smuggled).not.toHaveBeenCalled();
  });

  it('routes POST /tappify/crashes/groups to crashes.groups with the body input', async () => {
    const response = await call(
      {
        crashes: {
          groups: request => ({
            groups: [
              {
                externalId: 'SENTRY-1',
                signature: `since ${request.input.since ?? 'never'}`,
                platform: 'ios',
                affectedUsers: 3,
                affectedSessions: 5,
                trend: 'up',
                firstSeen: null,
                lastSeen: null,
                versionFirstSeen: null,
              },
            ],
          }),
        },
      },
      '/tappify/crashes/groups',
      { method: 'POST', body: body({ since: '2026-11-01T00:00:00Z' }) },
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      groups: [
        { externalId: 'SENTRY-1', signature: 'since 2026-11-01T00:00:00Z' },
      ],
    });
  });

  it('answers crashes/details without a handler with TAP_HANDLER_MISSING', async () => {
    const response = await call(
      { crashes: { groups: () => ({ groups: [] }) } },
      '/tappify/crashes/details',
      { method: 'POST', body: body({ externalId: 'SENTRY-1' }) },
    );
    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({
      error: { code: 'TAP_HANDLER_MISSING' },
    });
  });

  it('answers an unknown crashes operation like an unknown ads operation', async () => {
    const smuggled = vi.fn(() => ({ shouldNotRun: true }));
    const undeclared: string = 'other';
    const crashes = await call(
      { crashes: { [undeclared]: smuggled } },
      '/tappify/crashes/other',
      { method: 'POST', body: body() },
    );
    const ads = await call(
      { ads: { [undeclared]: smuggled } },
      '/tappify/ads/other',
      { method: 'POST', body: body() },
    );
    expect(crashes.status).toBe(404);
    expect(crashes.status).toBe(ads.status);
    expect(await crashes.json()).toMatchObject({
      error: { code: SERVER_ERROR_CODES.HANDLER_MISSING },
    });
    expect(await ads.json()).toMatchObject({
      error: { code: SERVER_ERROR_CODES.HANDLER_MISSING },
    });
    expect(smuggled).not.toHaveBeenCalled();
  });

  it('routes every code storage operation to its handler', async () => {
    const received: CodeStorageOperation[] = [];
    const codeStorage: Record<string, TappifyRouteHandler> = {};
    for (const operation of CODE_STORAGE_OPERATIONS) {
      codeStorage[operation] = request => {
        received.push(operation);
        return { operation, input: request.input };
      };
    }

    for (const operation of CODE_STORAGE_OPERATIONS) {
      const response = await call(
        { codeStorage },
        `/tappify/code-storage/${operation}`,
        {
          method: 'POST',
          body: body({ installation: { externalId: 'inst-1' } }),
        },
      );
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({
        operation,
        input: { installation: { externalId: 'inst-1' } },
      });
    }
    expect(received).toEqual([...CODE_STORAGE_OPERATIONS]);
  });

  it('answers the connected account from the connection handler', async () => {
    const connection = { externalId: 'inst-1', name: 'acme' };
    const response = await call(
      { connection: () => ({ connection }) },
      '/tappify/connection',
      { method: 'POST', body: body() },
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ connection });
  });

  it('answers a rejected field with its name in the code and 422', async () => {
    const response = await call(
      {
        metrics: () => {
          throw fieldRejected('project', 'The project is gone.');
        },
      },
      '/tappify/metrics',
      { method: 'POST', body: body() },
    );
    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({
      error: {
        code: 'TAP_FIELD_REJECTED:project',
        message: 'The project is gone.',
      },
    });
  });

  it('answers the choices of a field from the fieldOptions handler', async () => {
    const input = { field: 'project', values: {}, query: 'pin' };
    let received: unknown;
    const response = await call(
      {
        fieldOptions: request => {
          received = request.input;
          return {
            options: [
              { value: 'mobile-ios', label: 'mobile-ios', detail: 'iOS' },
            ],
            suggested: 'mobile-ios',
          };
        },
      },
      '/tappify/fields/options',
      { method: 'POST', body: body(input) },
    );
    expect(response.status).toBe(200);
    expect(received).toEqual(input);
    expect(await response.json()).toEqual({
      options: [{ value: 'mobile-ios', label: 'mobile-ios', detail: 'iOS' }],
      suggested: 'mobile-ios',
    });
  });

  it('answers a code storage operation without a handler with TAP_HANDLER_MISSING', async () => {
    const response = await call(
      { codeStorage: { exists: () => ({ exists: true }) } },
      '/tappify/code-storage/readFile',
      { method: 'POST', body: body() },
    );
    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({
      error: { code: SERVER_ERROR_CODES.HANDLER_MISSING },
    });
  });

  it('answers an undeclared code storage operation with 404 without calling it', async () => {
    const smuggled = vi.fn(() => ({ shouldNotRun: true }));
    const undeclared: string = 'forcePush';
    const response = await call(
      { codeStorage: { [undeclared]: smuggled } },
      '/tappify/code-storage/forcePush',
      { method: 'POST', body: body() },
    );
    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({
      error: { code: SERVER_ERROR_CODES.HANDLER_MISSING },
    });
    expect(smuggled).not.toHaveBeenCalled();
  });

  it('answers a rate_limited throw with 429, the retry time and Retry-After', async () => {
    const response = await call(
      {
        codeStorage: {
          readFile: () => {
            throw new TapServerError(
              CODE_STORAGE_ERROR_CODES.RATE_LIMITED,
              'GitLab is rate limiting this account.',
              429,
              { retryAfterSeconds: 60 },
            );
          },
        },
      },
      '/tappify/code-storage/readFile',
      { method: 'POST', body: body() },
    );
    expect(response.status).toBe(429);
    expect(response.headers.get('retry-after')).toBe('60');
    expect(await response.json()).toEqual({
      error: {
        code: 'rate_limited',
        message: 'GitLab is rate limiting this account.',
        retryAfterSeconds: 60,
      },
    });
  });

  it('answers a not_found throw without a retry time', async () => {
    const response = await call(
      {
        codeStorage: {
          branchTip: () => {
            throw new TapServerError(
              CODE_STORAGE_ERROR_CODES.NOT_FOUND,
              'No such repository.',
              404,
            );
          },
        },
      },
      '/tappify/code-storage/branchTip',
      { method: 'POST', body: body() },
    );
    expect(response.status).toBe(404);
    expect(response.headers.get('retry-after')).toBeNull();
    expect(await response.json()).toEqual({
      error: { code: 'not_found', message: 'No such repository.' },
    });
  });

  it('routes POST /tappify/chat/messages to chat.messages with the body input', async () => {
    const response = await call(
      {
        chat: {
          messages: request => {
            expect(request.input.message.id).toBe('dl_1');
            expect(request.input.destination.externalId).toBe('T1:C1');
            return { delivered: true, reference: 'ts-1' };
          },
        },
      },
      '/tappify/chat/messages',
      {
        method: 'POST',
        body: body({
          message: {
            id: 'dl_1',
            type: 'build.failed',
            title: 'Build 42 failed',
            body: 'The iOS build failed while signing.',
            url: 'https://app.tappify.dev/builds/42',
            severity: 'critical',
            project: { id: 'prj_1', name: 'Funnel' },
            facts: [{ label: 'Build', value: '42' }],
            occurredAt: '2026-11-19T10:00:00Z',
          },
          destination: {
            externalId: 'T1:C1',
            label: '#releases',
            config: {},
          },
        }),
      },
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      delivered: true,
      reference: 'ts-1',
    });
  });

  it('answers chat/destinations without a handler with TAP_HANDLER_MISSING', async () => {
    const response = await call(
      { chat: { disconnect: () => ({ ok: true }) } },
      '/tappify/chat/destinations',
      { method: 'POST', body: body({ tokens: {} }) },
    );
    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({
      error: { code: SERVER_ERROR_CODES.HANDLER_MISSING },
    });
  });

  it('answers an unknown chat operation like an unknown ads operation', async () => {
    const smuggled = vi.fn(() => ({ shouldNotRun: true }));
    const undeclared: string = 'other';
    const chat = await call(
      { chat: { [undeclared]: smuggled } },
      '/tappify/chat/other',
      { method: 'POST', body: body() },
    );
    const ads = await call(
      { ads: { [undeclared]: smuggled } },
      '/tappify/ads/other',
      { method: 'POST', body: body() },
    );
    expect(chat.status).toBe(404);
    expect(chat.status).toBe(ads.status);
    expect(await chat.json()).toMatchObject({
      error: { code: SERVER_ERROR_CODES.HANDLER_MISSING },
    });
    expect(await ads.json()).toMatchObject({
      error: { code: SERVER_ERROR_CODES.HANDLER_MISSING },
    });
    expect(smuggled).not.toHaveBeenCalled();
  });

  it('answers a DESTINATION_GONE throw with 422 and the code', async () => {
    const response = await call(
      {
        chat: {
          messages: () => {
            throw new TapServerError(
              CHAT_ERROR_CODES.DESTINATION_GONE,
              'The channel was deleted.',
              422,
            );
          },
        },
      },
      '/tappify/chat/messages',
      { method: 'POST', body: body() },
    );
    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({
      error: { code: 'DESTINATION_GONE', message: 'The channel was deleted.' },
    });
  });

  it('routes POST /tappify/keywords/metrics to keywords.metrics with the body input', async () => {
    const input = {
      platform: 'ios',
      country: 'us',
      lang: 'en',
      keywords: ['photo editor', 'collage maker'],
    };
    const response = await call(
      {
        keywords: {
          metrics: request => ({
            metrics: request.input.keywords.map(keyword => ({
              keyword,
              volume: request.input.platform === 'ios' ? 62 : null,
              difficulty: null,
            })),
          }),
        },
      },
      '/tappify/keywords/metrics',
      { method: 'POST', body: body(input) },
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      metrics: [
        { keyword: 'photo editor', volume: 62, difficulty: null },
        { keyword: 'collage maker', volume: 62, difficulty: null },
      ],
    });
  });

  it('routes POST /tappify/keywords/suggestions', async () => {
    const input = {
      platform: 'android',
      country: 'de',
      lang: 'de',
      seeds: ['photo editor'],
      storeAppId: 'com.example.photos',
    };
    const response = await call(
      {
        keywords: {
          suggestions: request => ({
            suggestions: request.input.seeds.map(seed => ({
              keyword: `${seed} ${request.input.storeAppId ?? ''}`,
              volume: 40,
            })),
          }),
        },
      },
      '/tappify/keywords/suggestions',
      { method: 'POST', body: body(input) },
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      suggestions: [{ keyword: 'photo editor com.example.photos', volume: 40 }],
    });
  });

  it('answers an unknown keywords operation like any unmounted route', async () => {
    const smuggled = vi.fn(() => ({ shouldNotRun: true }));
    const undeclared: string = 'rankings';
    const unknown = await call(
      { keywords: { [undeclared]: smuggled } },
      '/tappify/keywords/rankings',
      { method: 'POST', body: body() },
    );
    const unmounted = await call({}, '/tappify/keywords/metrics', {
      method: 'POST',
      body: body(),
    });
    expect(unknown.status).toBe(unmounted.status);
    expect(await unknown.json()).toMatchObject({
      error: { code: SERVER_ERROR_CODES.HANDLER_MISSING },
    });
    expect(await unmounted.json()).toMatchObject({
      error: { code: SERVER_ERROR_CODES.HANDLER_MISSING },
    });
    expect(smuggled).not.toHaveBeenCalled();
  });

  it('adapts a resolved target to legacy resolve only when set_status is absent', async () => {
    const input = {
      linkId: 'link_1',
      externalItemId: 'ISS-1',
      threadId: 'thread_1',
      tappifyStatus: 'resolved',
      providerStatusId: 'done',
      idempotencyKey: 'status_1',
      occurredAt: '2026-10-15T12:00:00Z',
    };
    const response = await call(
      {
        work: {
          resolve: request => ({
            legacy: request.input,
            credentials: request.credentials,
          }),
        },
      },
      '/tappify/work/set_status',
      { method: 'POST', body: body(input) },
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      legacy: { ...input, id: 'ISS-1' },
      credentials: { apiKey: 'k' },
    });
  });

  it('does not resolve an open target through the legacy handler', async () => {
    const response = await call(
      {
        work: {
          resolve: () => {
            throw new Error('Legacy handler must not run');
          },
        },
      },
      '/tappify/work/set_status',
      {
        method: 'POST',
        body: body({ tappifyStatus: 'open', externalItemId: 'ISS-1' }),
      },
    );
    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({
      error: { code: SERVER_ERROR_CODES.HANDLER_MISSING },
    });
  });

  it('prefers the modern status handler over legacy resolve', async () => {
    const response = await call(
      {
        work: {
          set_status: request => ({
            status: {
              id: request.input.providerStatusId,
              label: 'Done',
              stage: 'done',
            },
          }),
          resolve: () => {
            throw new Error('Legacy handler must not run');
          },
        },
      },
      '/tappify/work/set_status',
      {
        method: 'POST',
        body: body({ tappifyStatus: 'resolved', providerStatusId: 'done' }),
      },
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      status: { id: 'done', label: 'Done', stage: 'done' },
    });
  });

  it.each(['vendor', 'unexpected'])(
    'preserves a %s modern status failure without falling back',
    async failure => {
      let legacyCalls = 0;
      const response = await call(
        {
          work: {
            set_status: () => {
              if (failure === 'vendor')
                throw new TapServerError(
                  'STATUS_CONFLICT',
                  'Refresh the item.',
                  409,
                );
              throw new Error('private provider failure');
            },
            resolve: () => {
              legacyCalls += 1;
              return { legacy: true };
            },
          },
        },
        '/tappify/work/set_status',
        {
          method: 'POST',
          body: body({ tappifyStatus: 'resolved', externalItemId: 'ISS-1' }),
        },
      );
      expect(response.status).toBe(failure === 'vendor' ? 409 : 500);
      expect(await response.json()).toMatchObject({
        error: {
          code:
            failure === 'vendor'
              ? 'STATUS_CONFLICT'
              : SERVER_ERROR_CODES.INTERNAL_ERROR,
        },
      });
      expect(legacyCalls).toBe(0);
    },
  );

  it('answers health without a token', async () => {
    const response = await call(
      { health: () => ({ ok: true, version: '1.0.0' }) },
      '/tappify/health',
      {},
      false,
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true, version: '1.0.0' });
  });

  it('answers health with a default body when no handler is given', async () => {
    const response = await call({}, '/tappify/health', {}, false);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
  });

  it('rejects a missing token with 401', async () => {
    const response = await call(
      { procedures: { getSummary: () => ({ installs: 1 }) } },
      '/tappify/procedures/getSummary',
      { method: 'POST', body: body() },
      false,
    );

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({
      error: {
        code: 'TAP_TOKEN_MISSING',
        message:
          'This route needs an install token. Tappify sends it as Authorization: Bearer <token>; forward the header unchanged from your framework.',
      },
    });
  });

  it('rejects a request without X-Tappify-Event-Id with 400', async () => {
    const handler = createTappifyHandler({
      extensionId: 'starter',
      jwks,
      procedures: { getSummary: () => ({ installs: 1 }) },
    });

    const response = await handler(
      new Request('https://api.funnel-lab.dev/tappify/procedures/getSummary', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${await sign()}`,
        },
        body: body(),
      }),
    );

    expect(response.status).toBe(400);
    const payload: unknown = await response.json();
    expect(payload).toMatchObject({ error: { code: 'TAP_EVENT_ID_MISSING' } });
  });

  it('rejects a token minted for another extension with 401', async () => {
    const handler = createTappifyHandler({
      extensionId: 'other-extension',
      jwks,
      procedures: { getSummary: () => ({ installs: 1 }) },
    });

    const response = await handler(
      new Request('https://api.funnel-lab.dev/tappify/procedures/getSummary', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-tappify-event-id': 'evt_1',
          authorization: `Bearer ${await sign()}`,
        },
        body: body(),
      }),
    );

    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({
      error: { code: 'TAP_TOKEN_AUDIENCE' },
    });
  });

  it('routes a procedure and passes the typed request through', async () => {
    const getSummary = vi.fn<TappifyRouteHandler>(() => ({ installs: 42 }));
    const response = await call(
      { procedures: { getSummary } },
      '/tappify/procedures/getSummary',
      { method: 'POST', body: body({ days: 7 }) },
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ installs: 42 });

    const received = getSummary.mock.calls[0][0];
    expect(received.input).toEqual({ days: 7 });
    expect(received.credentials).toEqual({ apiKey: 'k' });
    expect(received.documents.settings).toEqual({ refreshMinutes: 15 });
    expect(received.context.filters.range.preset).toBe('30d');
    expect(received.install.id).toBe('ins_1');
    expect(received.eventId).toBe('evt_1');
    expect(received.claims.installId).toBe('ins_1');
  });

  it('takes the install from the signed claims, not from the body', async () => {
    const getSummary = vi.fn<TappifyRouteHandler>(() => ({ installs: 1 }));
    const forged = JSON.stringify({
      install: {
        id: 'ins_other',
        extensionId: 'other',
        projectId: 'prj_other',
        organizationId: 'org_other',
      },
      input: {},
    });

    const response = await call(
      { procedures: { getSummary } },
      '/tappify/procedures/getSummary',
      { method: 'POST', body: forged },
    );

    expect(response.status).toBe(200);
    expect(getSummary.mock.calls[0][0].install).toEqual({
      id: 'ins_1',
      extensionId: 'starter',
      projectId: 'prj_1',
      organizationId: 'org_1',
    });
  });

  it('falls back to the body install only where the token has no claim', async () => {
    const getSummary = vi.fn<TappifyRouteHandler>(() => ({ installs: 1 }));
    const handler = createTappifyHandler({
      extensionId: 'starter',
      jwks,
      procedures: { getSummary },
    });

    const response = await handler(
      new Request('https://api.funnel-lab.dev/tappify/procedures/getSummary', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-tappify-event-id': 'evt_1',
          authorization: `Bearer ${await sign({ projectId: undefined })}`,
        },
        body: body(),
      }),
    );

    expect(response.status).toBe(200);
    expect(getSummary.mock.calls[0][0].install.projectId).toBe('prj_1');
  });

  it('routes tools, mentions, actions, context, work and events', async () => {
    const options: Partial<TappifyHandlerOptions> = {
      tools: { compare: () => ({ type: 'value', value: 1 }) },
      mentions: {
        funnels: request => ({ items: [{ id: '1', label: request.input.q }] }),
      },
      actions: { send_push: () => ({ sent: 3 }) },
      context: { glossary: () => ({ summary: 'Funnel means…' }) },
      work: { resolve: () => ({ id: 'ISS-1' }) },
      events: { 'release.shipped': vi.fn() },
    };

    expect(
      (
        await call(options, '/tappify/tools/compare', {
          method: 'POST',
          body: body(),
        })
      ).status,
    ).toBe(200);
    expect(
      await (
        await call(options, '/tappify/mentions/funnels?q=onboarding')
      ).json(),
    ).toEqual({ items: [{ id: '1', label: 'onboarding' }] });
    expect(
      (
        await call(options, '/tappify/actions/send_push', {
          method: 'POST',
          body: body(),
        })
      ).status,
    ).toBe(200);
    expect((await call(options, '/tappify/context/glossary')).status).toBe(200);
    expect(
      (
        await call(options, '/tappify/work/resolve', {
          method: 'POST',
          body: body(),
        })
      ).status,
    ).toBe(200);

    const events = await call(options, '/tappify/events', {
      method: 'POST',
      body: body({}, { name: 'release.shipped', payload: { version: '4.2' } }),
    });
    expect(events.status).toBe(204);
    expect(options.events?.['release.shipped']).toHaveBeenCalledTimes(1);
  });

  it('turns a thrown TapServerError into the wire shape', async () => {
    const response = await call(
      {
        procedures: {
          getSummary: () => {
            throw new TapServerError(
              'FUNNEL_UNAVAILABLE',
              'The funnel needs one shipped release. Ship a release, then retry.',
              503,
            );
          },
        },
      },
      '/tappify/procedures/getSummary',
      { method: 'POST', body: body() },
    );

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      error: {
        code: 'FUNNEL_UNAVAILABLE',
        message:
          'The funnel needs one shipped release. Ship a release, then retry.',
      },
    });
  });

  it('hides an unexpected throw behind INTERNAL_ERROR', async () => {
    const response = await call(
      {
        procedures: {
          getSummary: () => {
            throw new Error('connection string: postgres://user:pw@host');
          },
        },
      },
      '/tappify/procedures/getSummary',
      { method: 'POST', body: body() },
    );

    expect(response.status).toBe(500);
    const text = await response.text();
    expect(text).not.toContain('postgres://');
    expect(text).toContain(SERVER_ERROR_CODES.INTERNAL_ERROR);
  });

  it('separates a path with no route from a route with no handler', async () => {
    const outside = await call({}, '/nope');
    expect(outside.status).toBe(404);
    expect(await outside.json()).toMatchObject({
      error: { code: SERVER_ERROR_CODES.ROUTE_UNKNOWN },
    });

    const unknownKind = await call({}, '/tappify/bogus/thing', {
      method: 'POST',
      body: body(),
    });
    expect(unknownKind.status).toBe(404);
    expect(await unknownKind.json()).toMatchObject({
      error: { code: SERVER_ERROR_CODES.ROUTE_UNKNOWN },
    });

    const noHandler = await call(
      { procedures: {} },
      '/tappify/procedures/getSummary',
      { method: 'POST', body: body() },
    );
    expect(noHandler.status).toBe(404);
    expect(await noHandler.json()).toMatchObject({
      error: { code: SERVER_ERROR_CODES.HANDLER_MISSING },
    });
  });

  it('answers every failure with a code SERVER_ERROR_CODES declares', async () => {
    const codes = new Set<string>(Object.values(SERVER_ERROR_CODES));
    const failures = [
      await call({}, '/nope'),
      await call({}, '/tappify/procedures/getSummary', {
        method: 'POST',
        body: body(),
      }),
      await call(
        { procedures: { getSummary: () => ({ installs: 1 }) } },
        '/tappify/procedures/getSummary',
        { method: 'POST', body: body() },
        false,
      ),
      await call({}, '/tappify/procedures/getSummary', {
        method: 'POST',
        body: 'not json',
      }),
    ];

    for (const failure of failures) {
      const payload = (await failure.json()) as { error: { code: string } };
      expect(codes).toContain(payload.error.code);
    }
  });

  it('refuses a body over 1 MB with no content-length to trust', async () => {
    const oversized = JSON.stringify({
      input: { blob: 'x'.repeat(1_100_000) },
    });

    const response = await call(
      { metrics: () => ({ series: [] }) },
      '/tappify/metrics',
      { method: 'POST', body: oversized },
    );

    expect(response.status).toBe(413);
    expect(await response.json()).toMatchObject({
      error: { code: SERVER_ERROR_CODES.BODY_TOO_LARGE },
    });
  });

  it('routes metrics and answers the sync contract shape', async () => {
    const metrics = vi.fn<TappifyRouteHandler<MetricsInput, MetricsResponse>>(
      request => ({
        series: [
          {
            metric: request.input.metrics[0],
            unit: 'count',
            points: [[request.input.from, 42]],
          },
        ],
      }),
    );

    const response = await call({ metrics }, '/tappify/metrics', {
      method: 'POST',
      body: body({
        projectId: 'prj_1',
        platform: 'ios',
        metrics: ['active_users'],
        from: '2026-09-01T00:00:00Z',
        to: '2026-09-02T00:00:00Z',
      }),
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      series: [
        {
          metric: 'active_users',
          unit: 'count',
          points: [['2026-09-01T00:00:00Z', 42]],
        },
      ],
    });

    const received = metrics.mock.calls[0][0];
    expect(received.input.platform).toBe('ios');
    expect(received.input.metrics).toEqual(['active_users']);
  });

  it('honours basePath for a framework that mounts it under a prefix', async () => {
    const handler = createTappifyHandler({
      extensionId: 'starter',
      jwks,
      basePath: '/api',
      health: () => ({ ok: true }),
    });

    const response = await handler(
      new Request('https://api.funnel-lab.dev/api/tappify/health'),
    );

    expect(response.status).toBe(200);
  });
});
