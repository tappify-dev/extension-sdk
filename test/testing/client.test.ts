import { describe, expect, expectTypeOf, it } from 'vitest';
import { TapError, TapServerError } from '../../src/client/errors';
import { SERVER_ERROR_CODES } from '../../src/server/codes';
import {
  createTappifyHandler,
  type TappifyFetchHandler,
} from '../../src/server/handler';
import type {
  MetricsInput,
  TappifyHandlerOptions,
  ToolOpenLink,
} from '../../src/server/types';
import {
  createTapMock,
  createTestClient,
  signTestToken,
  testJwks,
  validateMetricsResponse,
  validateToolResponse,
} from '../../src/testing';

describe('signTestToken and testJwks', () => {
  it('signs a token the handler verifies against the test key set', async () => {
    const token = await signTestToken();
    const jwks = await testJwks();

    expect(token.split('.')).toHaveLength(3);
    expect(jwks.keys[0].kty).toBe('RSA');
    expect(jwks.keys[0].kid).toBe('tappify-test-key');
  });
});

describe('createTestClient', () => {
  it('returns a tool card with its typed open link', async () => {
    const open = { page: 'decks', path: '/new', search: { template: 'seed' } };
    const client = createTestClient({
      extensionId: 'starter',
      tools: {
        draft_deck: () => ({ label: 'Deck ready', value: 'Seed pitch', open }),
      },
    });
    const result = await client.tool('draft_deck', {});
    expect(result).toEqual({ label: 'Deck ready', value: 'Seed pitch', open });
    expectTypeOf(result)
      .toHaveProperty('open')
      .toEqualTypeOf<ToolOpenLink | undefined>();
  });

  it('sends typed work input within the existing envelope and returns its output', async () => {
    const client = createTestClient(
      {
        extensionId: 'starter',
        work: {
          configure: request => ({
            generation: request.input.generation,
            configurationRevision: request.input.configurationRevision,
            registeredWebhookIds: [
              request.credentials.apiKey,
              String(request.documents.settings?.refreshMinutes),
              request.install.id,
            ],
          }),
        },
      },
      {
        credentials: { apiKey: 'key_1' },
        documents: { settings: { refreshMinutes: 15 } },
      },
    );
    expect(
      await client.work('configure', {
        idempotencyKey: 'configure_1',
        occurredAt: '2026-10-15T12:00:00Z',
        callbackUrl: 'https://tappify.test/hooks',
        secret: 'secret',
        generation: 2,
        configurationRevision: 3,
        containerId: 'container_1',
        itemTypeId: 'issue',
        fields: {},
        openStatusId: 'todo',
        resolvedStatusId: 'done',
        commentsEnabled: true,
      }),
    ).toEqual({
      generation: 2,
      configurationRevision: 3,
      registeredWebhookIds: ['key_1', '15', 'ins_test'],
    });
  });

  it('keeps the deprecated status and resolve client routes usable', async () => {
    const client = createTestClient({
      extensionId: 'starter',
      work: {
        status: request => ({ status: request.input.id }),
        resolve: request => ({ resolved: request.input.id }),
      },
    });
    // eslint-disable-next-line @typescript-eslint/no-deprecated -- Assert SDK v2 compatibility.
    expect(await client.work('status', { id: 'ISS-1' })).toEqual({
      status: 'ISS-1',
    });
    // eslint-disable-next-line @typescript-eslint/no-deprecated -- Assert SDK v2 compatibility.
    expect(await client.work('resolve', { id: 'ISS-1' })).toEqual({
      resolved: 'ISS-1',
    });
  });

  it('rethrows work handler errors with their wire code and status', async () => {
    const client = createTestClient({
      extensionId: 'starter',
      work: {
        disconnect: () => {
          throw new TapServerError('CLEANUP_FAILED', 'Retry cleanup.', 503);
        },
      },
    });
    await expect(
      client.work('disconnect', {
        idempotencyKey: 'disconnect_1',
        occurredAt: '2026-10-15T12:00:00Z',
        generation: 2,
        registeredWebhookIds: [],
      }),
    ).rejects.toMatchObject({ code: 'CLEANUP_FAILED', status: 503 });
  });

  const options: TappifyHandlerOptions = {
    extensionId: 'starter',
    health: () => ({ ok: true }),
    connection: () => ({ connection: { externalId: '42', name: 'acme' } }),
    procedures: {
      getSummary: (request: { input: unknown }) => ({ echoed: request.input }),
      failing: () => {
        throw new TapServerError(
          'SUMMARY_UNAVAILABLE',
          'Connect a store first, then retry.',
          503,
        );
      },
    },
    metrics: () => ({
      series: [
        {
          metric: 'active_users',
          unit: 'count' as const,
          points: [['2026-09-01T00:00:00Z', 42] as [string, number]],
        },
      ],
    }),
    tools: { compare: () => ({ label: 'x', left: {}, right: {} }) },
    mentions: {
      funnels: (request: { input: { q: string } }) => ({
        items: [{ id: '1', label: request.input.q }],
      }),
    },
    context: { release_notes: () => ({ summary: 'Shipped 4.2.0' }) },
    events: { 'release.shipped': () => undefined },
  };

  it('drives every route the way the host does', async () => {
    const client = createTestClient(options);

    expect(await client.health()).toEqual({ ok: true });
    expect(await client.connection()).toEqual({
      connection: { externalId: '42', name: 'acme' },
    });
    expect(await client.procedure('getSummary', { days: 7 })).toEqual({
      echoed: { days: 7 },
    });
    expect(await client.tool('compare', {})).toMatchObject({ label: 'x' });
    expect(await client.mention('funnels', 'onboarding')).toEqual({
      items: [{ id: '1', label: 'onboarding' }],
    });
    expect(await client.context('release_notes')).toEqual({
      summary: 'Shipped 4.2.0',
    });
    await expect(
      client.event('release.shipped', { version: '4.2.0' }),
    ).resolves.toBeUndefined();
  });

  it('sends the metrics pull body nested under input', async () => {
    const input: MetricsInput = {
      projectId: 'prj_north',
      platform: 'ios',
      metrics: ['active_users'],
      from: '2026-09-01',
      to: '2026-09-08',
    };
    let received: unknown = null;

    const client = createTestClient({
      extensionId: 'starter',
      metrics: request => {
        received = request.input;
        return { series: [] };
      },
    });

    expect(await client.metrics(input)).toEqual({ series: [] });
    expect(received).toEqual(input);
  });

  it('rethrows a vendor error as TapServerError with its status', async () => {
    const client = createTestClient(options);

    await expect(client.procedure('failing')).rejects.toMatchObject({
      name: 'TapServerError',
      code: 'SUMMARY_UNAVAILABLE',
      status: 503,
    });
  });

  it('surfaces the wire code when the handler has no such route', async () => {
    const client = createTestClient(options);

    await expect(client.procedure('missing')).rejects.toMatchObject({
      code: SERVER_ERROR_CODES.HANDLER_MISSING,
      status: 404,
    });
    await expect(client.raw('GET', '/elsewhere')).resolves.toMatchObject({
      status: 404,
    });
  });

  it('gives every call its own idempotency key unless one is pinned', async () => {
    const seen: (string | null)[] = [];
    const recording: TappifyHandlerOptions = {
      extensionId: 'starter',
      events: {
        'release.shipped': request => {
          seen.push(request.request.headers.get('x-tappify-event-id'));
        },
      },
    };

    const client = createTestClient(recording);
    await client.event('release.shipped', { version: '4.2.0' });
    await client.event('release.shipped', { version: '4.3.0' });

    const pinned = createTestClient(recording, { eventId: 'evt_fixed' });
    await pinned.event('release.shipped', { version: '4.4.0' });

    expect(seen).toEqual([
      'evt_/tappify/events_1',
      'evt_/tappify/events_2',
      'evt_fixed',
    ]);
  });

  it('refuses a built handler and names the options object instead', () => {
    const handler: TappifyFetchHandler = () =>
      Promise.resolve(new Response(null, { status: 204 }));
    const target: TappifyHandlerOptions = Object.assign(handler, {
      extensionId: 'starter',
    });

    let thrown: unknown;
    try {
      createTestClient(target);
    } catch (error) {
      thrown = error;
    }

    expect(TapError.is(thrown)).toBe(true);
    if (!TapError.is(thrown)) throw new Error('unreachable');
    expect(thrown.code).toBe('TAP_TEST_TARGET_INVALID');
    expect(thrown.message).toContain('createTestClient(handlerOptions)');
    expect(thrown.message).toContain('testJwks()');
  });

  it('builds the handler against the test key set', async () => {
    const client = createTestClient(options);
    const response = await client.raw('GET', '/tappify/health');

    expect(response.status).toBe(200);
  });

  it('reports a non-JSON failure instead of throwing a SyntaxError', async () => {
    const mock = createTapMock({
      handler: () =>
        Promise.resolve(
          new Response('<html>502 Bad Gateway</html>', { status: 502 }),
        ),
    });

    await expect(mock.tap.server.getSummary({})).rejects.toMatchObject({
      name: 'TapServerError',
      code: SERVER_ERROR_CODES.INTERNAL_ERROR,
      status: 502,
    });
  });

  it('signs a token for createTapMock when the vendor passes only a handler', async () => {
    const mock = createTapMock({
      handler: createTappifyHandler({ ...options, jwks: await testJwks() }),
    });

    await expect(mock.tap.server.getSummary({ days: 7 })).resolves.toEqual({
      echoed: { days: 7 },
    });
  });

  it('lets createTapMock drive the same handler from tap.server', async () => {
    const mock = createTapMock({
      handler: createTappifyHandler({ ...options, jwks: await testJwks() }),
      handlerToken: await signTestToken({}, { extensionId: 'starter' }),
    });

    await expect(mock.tap.server.getSummary({ days: 7 })).resolves.toEqual({
      echoed: { days: 7 },
    });
    await expect(mock.tap.server.failing({})).rejects.toMatchObject({
      name: 'TapServerError',
      code: 'SUMMARY_UNAVAILABLE',
      status: 503,
    });
  });
});

describe('response validators', () => {
  it('checks a metrics response against the declared metrics', () => {
    const declared = [
      {
        key: 'active_users',
        label: 'Active users',
        unit: 'count' as const,
        kind: 'gauge' as const,
      },
    ];

    expect(
      validateMetricsResponse(
        {
          series: [
            { metric: 'active_users', unit: 'count', points: [['t', 1]] },
          ],
        },
        declared,
      ),
    ).toEqual([]);

    expect(
      validateMetricsResponse(
        { series: [{ metric: 'ghost', unit: 'count', points: [] }] },
        declared,
      )[0],
    ).toContain('not declared');

    expect(
      validateMetricsResponse(
        { series: [{ metric: 'active_users', unit: 'ratio', points: [] }] },
        declared,
      )[0],
    ).toContain('declared as "count"');

    expect(
      validateMetricsResponse(
        {
          series: [{ metric: 'active_users', unit: 'count', points: [['t']] }],
        },
        declared,
      )[0],
    ).toContain('[timestamp, value] pair');

    expect(validateMetricsResponse({}, declared)[0]).toContain('"series"');
  });

  describe('metrics state', () => {
    it('accepts an object, null or no state', () => {
      expect(
        validateMetricsResponse({ series: [], state: { reportId: 'r-1' } }, []),
      ).toEqual([]);
      expect(validateMetricsResponse({ series: [], state: null }, [])).toEqual(
        [],
      );
      expect(validateMetricsResponse({ series: [] }, [])).toEqual([]);
    });

    it('rejects a state that is not an object', () => {
      expect(
        validateMetricsResponse({ series: [], state: ['r-1'] }, [])[0],
      ).toContain('"state" must be an object or null');
      expect(
        validateMetricsResponse({ series: [], state: 'r-1' }, [])[0],
      ).toContain('"state" must be an object or null');
    });

    it('rejects a state over 4096 characters', () => {
      expect(
        validateMetricsResponse(
          { series: [], state: { note: 'x'.repeat(4096) } },
          [],
        )[0],
      ).toContain('over 4096 characters');
    });
  });

  describe('metrics series platform', () => {
    const declared = [
      {
        key: 'active_users',
        label: 'Active users',
        unit: 'count' as const,
        kind: 'gauge' as const,
        dimensions: [
          { key: 'country', label: 'Country' },
          { key: 'source', label: 'Source' },
        ],
      },
    ];

    it('accepts a series for one store', () => {
      expect(
        validateMetricsResponse(
          {
            series: [
              {
                metric: 'active_users',
                unit: 'count',
                platform: 'ios',
                points: [['t', 1]],
              },
            ],
          },
          declared,
        ),
      ).toEqual([]);
    });

    it('rejects a platform that is not a store', () => {
      expect(
        validateMetricsResponse(
          {
            series: [
              {
                metric: 'active_users',
                unit: 'count',
                platform: 'web',
                points: [['t', 1]],
              },
            ],
          },
          declared,
        ),
      ).toEqual([
        'series[0] has platform "web". Use "ios" or "android", or leave it out for both.',
      ]);
      expect(
        validateMetricsResponse(
          {
            series: [
              {
                metric: 'active_users',
                unit: 'count',
                platform: { store: 'ios' },
                points: [['t', 1]],
              },
            ],
          },
          declared,
        ),
      ).toEqual([
        'series[0] has platform {"store":"ios"}. Use "ios" or "android", or leave it out for both.',
      ]);
    });

    it('rejects two series with the same metric, dimensions and platform', () => {
      expect(
        validateMetricsResponse(
          {
            series: [
              {
                metric: 'active_users',
                unit: 'count',
                dimensions: { country: 'US', source: 'organic' },
                points: [['t', 1]],
              },
              {
                metric: 'active_users',
                unit: 'count',
                points: [['t', 2]],
              },
              {
                metric: 'active_users',
                unit: 'count',
                dimensions: { source: 'organic', country: 'US' },
                points: [['t', 3]],
              },
            ],
          },
          declared,
        ),
      ).toEqual([
        'series[2] repeats series[0]: same metric, dimensions and platform. Merge them into one series.',
      ]);
    });

    it('accepts the same metric split into an ios and an android series', () => {
      expect(
        validateMetricsResponse(
          {
            series: [
              {
                metric: 'active_users',
                unit: 'count',
                platform: 'ios',
                points: [['t', 1]],
              },
              {
                metric: 'active_users',
                unit: 'count',
                platform: 'android',
                points: [['t', 2]],
              },
            ],
          },
          declared,
        ),
      ).toEqual([]);
    });

    it('accepts the same metric with different dimensions', () => {
      expect(
        validateMetricsResponse(
          {
            series: [
              {
                metric: 'active_users',
                unit: 'count',
                dimensions: { country: 'US' },
                points: [['t', 1]],
              },
              {
                metric: 'active_users',
                unit: 'count',
                dimensions: { country: 'GB' },
                points: [['t', 2]],
              },
            ],
          },
          declared,
        ),
      ).toEqual([]);
    });
  });

  it('checks a tool response against its declared card', () => {
    expect(validateToolResponse({ label: 'a', value: 1 }, 'value')).toEqual([]);
    expect(validateToolResponse({ label: 'a' }, 'value')[0]).toContain(
      '"value"',
    );
    expect(validateToolResponse('nope', 'list')[0]).toContain('an object');
  });
});

describe('tool response open links', () => {
  const card = { label: 'Deck ready', value: 'Seed pitch' };

  it('accepts an open link to a declared page', () => {
    expect(
      validateToolResponse(
        {
          ...card,
          open: { page: 'decks', path: '/new', search: { template: 'seed' } },
        },
        'value',
        ['decks'],
      ),
    ).toEqual([]);
  });

  it('refuses an open link to an undeclared page', () => {
    expect(
      validateToolResponse({ ...card, open: { page: 'other' } }, 'value', [
        'decks',
      ]),
    ).toEqual(['open.page "other" is not a page this extension declares.']);
  });

  it('refuses a path that does not start with a slash', () => {
    expect(
      validateToolResponse(
        { ...card, open: { page: 'decks', path: 'new' } },
        'value',
        ['decks'],
      ),
    ).toEqual(['open.path starts with "/".']);
  });

  it('refuses an oversized search value', () => {
    expect(
      validateToolResponse(
        {
          ...card,
          open: { page: 'decks', search: { note: 'x'.repeat(301) } },
        },
        'value',
        ['decks'],
      ),
    ).toEqual(['open.search.note is longer than 300 characters.']);
  });

  it('refuses more than ten search keys', () => {
    const search = Object.fromEntries(
      Array.from({ length: 11 }, (_, index) => [`key${index}`, '']),
    );
    expect(
      validateToolResponse(
        { ...card, open: { page: 'decks', search } },
        'value',
      ),
    ).toEqual(['open.search has at most 10 keys.']);
  });

  it('refuses malformed links and search values', () => {
    expect(validateToolResponse({ ...card, open: [] }, 'value')).toEqual([
      'open is an object.',
    ]);
    expect(validateToolResponse({ ...card, open: {} }, 'value')).toEqual([
      'open.page is a non-empty string.',
    ]);
    expect(
      validateToolResponse(
        { ...card, open: { page: 'decks', search: [] } },
        'value',
      ),
    ).toEqual(['open.search is an object.']);
    expect(
      validateToolResponse(
        { ...card, open: { page: 'decks', search: { note: 1 } } },
        'value',
      ),
    ).toEqual(['open.search.note is a string.']);
  });

  it('skips the page check when pages are not given', () => {
    expect(
      validateToolResponse({ ...card, open: { page: 'anything' } }, 'value'),
    ).toEqual([]);
  });
});
