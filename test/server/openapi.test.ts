import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { EVENTS } from '../../src/manifest/constants';
import { SERVER_ERROR_CODES } from '../../src/server/codes';
import { createTappifyHandler } from '../../src/server/handler';
import { signTestToken, testJwks } from '../../src/testing/client';

interface Document {
  paths: Record<string, Record<string, unknown>>;
}

const document = JSON.parse(
  readFileSync(resolve(__dirname, '../../schema/server-openapi.json'), 'utf8'),
) as Document;

const routes = Object.entries(document.paths)
  .filter(
    ([path]) => path.startsWith('/tappify/') && path !== '/tappify/health',
  )
  .flatMap(([path, methods]) =>
    Object.keys(methods)
      .filter(method => method === 'get' || method === 'post')
      .map(method => ({ path, method: method.toUpperCase() })),
  );

describe('the server protocol document', () => {
  it('lists the health route without a token', () => {
    expect(document.paths['/tappify/health']).toMatchObject({
      get: { security: [] },
    });
  });

  it.each(routes)(
    'names a route the handler knows: $method $path',
    async ({ path, method }) => {
      const handler = createTappifyHandler({
        extensionId: 'starter',
        jwks: await testJwks(),
      });

      const response = await handler(
        new Request(
          `https://vendor.test${path.replace(/\{\w+\}/g, 'sample')}`,
          {
            method,
            headers: {
              authorization: `Bearer ${await signTestToken()}`,
              'x-tappify-event-id': 'evt_1',
              ...(method === 'POST'
                ? { 'content-type': 'application/json' }
                : {}),
            },
            ...(method === 'POST'
              ? {
                  body: JSON.stringify({
                    event: { name: EVENTS[0], payload: {} },
                  }),
                }
              : {}),
          },
        ),
      );

      const body = (await response.json()) as { error: { code: string } };
      expect(body.error.code).toBe(SERVER_ERROR_CODES.HANDLER_MISSING);
    },
  );
});
