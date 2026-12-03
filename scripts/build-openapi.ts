import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { format, resolveConfig } from 'prettier';
import { createGenerator } from 'ts-json-schema-generator';
import { EVENTS } from '../src/manifest/constants';
import { SERVER_ERROR_CODES } from '../src/server/codes';
import { DEFAULT_JWKS_URL } from '../src/server/token';

type Json = Record<string, unknown>;

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const sdkTarget = resolve(root, 'schema/server-openapi.json');
const docsRoot = resolve(
  root,
  process.env.TAPPIFY_DOCS_ROOT ?? '../documentation',
);
const docsTarget = join(docsRoot, 'extensions/reference/server-openapi.json');
const check = process.argv.includes('--check');

const TAPPIFY_ORIGIN = new URL(DEFAULT_JWKS_URL).origin;
const SCHEMAS = '#/components/schemas/';

const FAMILY_LABELS: Record<string, string> = {
  work: 'Work destinations',
  ads: 'Ad networks',
  keywords: 'Keyword data',
  crashes: 'Crashes',
  'code-storage': 'Code storage',
  chat: 'Chat',
};

function isRecord(value: unknown): value is Json {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function record(value: unknown, what: string): Json {
  if (!isRecord(value)) throw new Error(`${what} is not an object schema`);
  return value;
}

/**
 * ts-json-schema-generator writes draft-07. OpenAPI 3.1 keeps schemas under
 * components, spells a tuple as `prefixItems`, and takes `deprecated` as a
 * boolean, so the reason a TSDoc tag gives moves into the description.
 */
function relink(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(relink);
  if (!isRecord(value)) return value;

  const out: Json = {};
  for (const [key, nested] of Object.entries(value)) {
    if (key === '$ref' && typeof nested === 'string') {
      out[key] = nested.replace('#/definitions/', SCHEMAS);
    } else if (key === 'items' && Array.isArray(nested)) {
      out.prefixItems = relink(nested);
    } else if (key === 'deprecated' && typeof nested === 'string') {
      out.deprecated = true;
      out.description = `Deprecated. ${nested}`;
    } else {
      out[key] = relink(nested);
    }
  }
  return out;
}

/** The containers the wire types are read through are not part of the protocol. */
function prune(document: Json, pool: Json, keep: string[]): void {
  for (;;) {
    const text = JSON.stringify(document);
    const unused = Object.keys(pool).filter(
      name =>
        !keep.includes(name) &&
        !text.includes(`"${SCHEMAS}${encodeURIComponent(name)}"`) &&
        !text.includes(`"${SCHEMAS}${name}"`),
    );
    if (unused.length === 0) return;
    for (const name of unused) delete pool[name];
  }
}

const generated = createGenerator({
  path: resolve(root, 'scripts/openapi/wire.ts'),
  tsconfig: resolve(root, 'tsconfig.json'),
  type: 'Protocol',
  skipTypeCheck: true,
  topRef: false,
  additionalProperties: true,
}).createSchema('Protocol');

const schemas = record(relink(generated.definitions ?? {}), 'definitions');
const protocol = record(relink(generated.properties ?? {}), 'Protocol');

function resolveRef(schema: unknown, what: string): Json {
  const node = record(schema, what);
  if (typeof node.$ref !== 'string') return node;
  return record(schemas[node.$ref.slice(SCHEMAS.length)], node.$ref);
}

function properties(schema: unknown, what: string): Json {
  return record(resolveRef(schema, what).properties, `${what}.properties`);
}

function describe(schema: unknown): string | undefined {
  if (!isRecord(schema)) return undefined;
  if (typeof schema.description === 'string') return schema.description;
  if (typeof schema.$ref !== 'string') return undefined;
  const target = schemas[schema.$ref.slice(SCHEMAS.length)];
  return isRecord(target) && typeof target.description === 'string'
    ? target.description
    : undefined;
}

const ref = (name: string): Json => {
  if (schemas[name] === undefined) throw new Error(`no schema named ${name}`);
  return { $ref: `${SCHEMAS}${name}` };
};

const jsonBody = (schema: unknown): Json => ({
  required: true,
  content: { 'application/json': { schema } },
});

const answer = (description: string, schema?: unknown): Json =>
  schema === undefined
    ? { description }
    : { description, content: { 'application/json': { schema } } };

/** A call body whose `input` is narrowed to one route's own shape. */
function callBody(input: unknown): Json {
  return jsonBody({
    allOf: [ref('CallBody'), { type: 'object', properties: { input } }],
  });
}

const EVENT_ID = { $ref: '#/components/parameters/EventId' };
const INSTALL_TOKEN = [{ installToken: [] }];

const FAILURES: Json = {
  '400': { $ref: '#/components/responses/BadRequest' },
  '401': { $ref: '#/components/responses/Unauthorized' },
  '404': { $ref: '#/components/responses/NotFound' },
  '413': { $ref: '#/components/responses/TooLarge' },
  default: { $ref: '#/components/responses/Failure' },
};

interface Call {
  method: 'get' | 'post';
  tag: string;
  id: string;
  summary: string;
  description: string;
  parameters?: Json[];
  input?: unknown;
  output?: unknown;
  outputDescription?: string;
}

function called(call: Call): Json {
  const parameters = [...(call.parameters ?? []), EVENT_ID];
  const success =
    call.output === undefined
      ? { '204': answer(call.outputDescription ?? 'Handled.') }
      : {
          '200': answer(
            call.outputDescription ?? 'The answer, as JSON.',
            call.output,
          ),
        };

  return {
    [call.method]: {
      operationId: call.id,
      tags: [call.tag],
      summary: call.summary,
      description: call.description,
      security: INSTALL_TOKEN,
      parameters,
      ...(call.method === 'post'
        ? { requestBody: callBody(call.input ?? {}) }
        : {}),
      responses: { ...success, ...FAILURES },
    },
  };
}

const named = (name: string, description: string): Json => ({
  name,
  in: 'path',
  required: true,
  description,
  schema: { type: 'string' },
});

const paths: Json = {};

paths['/tappify/health'] = {
  get: {
    operationId: 'health',
    tags: ['Core'],
    summary: 'Health',
    description:
      'Tappify asks this at every publish, once per base URL the manifest declares, and stops the publish unless the answer is a 200 within three seconds. The call carries no token and no event id, and a redirect counts as a failure.',
    security: [],
    responses: {
      '200': answer('The server is up.', protocol.health),
    },
  },
};

const metrics = properties(protocol.metrics, 'metrics');
paths['/tappify/metrics'] = called({
  method: 'post',
  tag: 'Core',
  id: 'metrics',
  summary: 'Metrics',
  description:
    'A connector sync, on the cadence the manifest declares. Answer one series per metric that was asked for.',
  input: metrics.input,
  output: metrics.output,
});

paths['/tappify/connection'] = called({
  method: 'post',
  tag: 'Core',
  id: 'connection',
  summary: 'Connection',
  description:
    'Called for an extension that declares `server.connect`, to learn which provider account the install in the token is connected to.',
  output: protocol.connection,
});

const fieldOptions = properties(protocol.fieldOptions, 'fieldOptions');
paths['/tappify/fields/options'] = called({
  method: 'post',
  tag: 'Core',
  id: 'fieldOptions',
  summary: 'Field options',
  description:
    'The choices of a field the manifest declares with `source: "server"`, asked for while the owner fills in the install form.',
  input: fieldOptions.input,
  output: fieldOptions.output,
});

paths['/tappify/procedures/{name}'] = called({
  method: 'post',
  tag: 'Core',
  id: 'procedure',
  summary: 'Procedure',
  description:
    'The extension UI called `tap.server.<name>`. The input and the answer are whatever the manifest declares for that procedure.',
  parameters: [named('name', 'A procedure the manifest declares.')],
  output: {},
});

paths['/tappify/tools/{toolId}'] = called({
  method: 'post',
  tag: 'Assistant',
  id: 'tool',
  summary: 'Tool',
  description:
    "The assistant called one of the tools the manifest declares. The input follows the tool's declared schema.",
  parameters: [named('toolId', 'A tool the manifest declares.')],
  output: protocol.toolAnswer,
});

paths['/tappify/actions/{actionId}'] = called({
  method: 'post',
  tag: 'Assistant',
  id: 'action',
  summary: 'Action',
  description:
    'The owner approved an action. The input follows the schema the manifest declares for it, and storage writes are accepted while you handle the call.',
  parameters: [named('actionId', 'An action the manifest declares.')],
  output: {},
});

paths['/tappify/mentions/{mentionId}'] = called({
  method: 'get',
  tag: 'Assistant',
  id: 'mention',
  summary: 'Mention items',
  description: 'The owner opened the mention picker and typed a search.',
  parameters: [
    named('mentionId', 'A mention the manifest declares.'),
    {
      name: 'q',
      in: 'query',
      required: false,
      description: 'What the owner typed, or empty.',
      schema: { type: 'string' },
    },
  ],
  output: protocol.mentionItems,
});

paths['/tappify/context/{contextId}'] = called({
  method: 'get',
  tag: 'Assistant',
  id: 'context',
  summary: 'Context block',
  description:
    'A chat turn started, or a mention resolved. Answer quickly: the owner is waiting on the reply.',
  parameters: [named('contextId', 'A context provider the manifest declares.')],
  output: protocol.contextBlock,
});

paths['/tappify/events'] = {
  post: {
    operationId: 'event',
    tags: ['Core'],
    summary: 'Event',
    description:
      'A Tappify event the manifest subscribes to. Answer 204 once it is handled. A 5xx or an unreachable server is retried three times, so the same event can arrive more than once: deduplicate on what the payload names.',
    security: INSTALL_TOKEN,
    parameters: [EVENT_ID],
    requestBody: jsonBody(protocol.eventCallBody),
    responses: { '204': answer('Handled.'), ...FAILURES },
  },
};

const words = (name: string): string =>
  name
    .replace(/_/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .toLowerCase();

const sentence = (text: string): string =>
  text.charAt(0).toUpperCase() + text.slice(1);

for (const [family, map] of Object.entries(
  properties(protocol.families, 'families'),
)) {
  const label = FAMILY_LABELS[family];
  if (label === undefined) {
    throw new Error(
      `no label for the ${family} routes; add it to FAMILY_LABELS`,
    );
  }

  for (const [operation, shape] of Object.entries(
    properties(map, `families.${family}`),
  )) {
    const io = properties(shape, `${family}.${operation}`);
    const camel = `${family}-${operation}`.replace(
      /[-_](\w)/g,
      (_m, c: string) => c.toUpperCase(),
    );

    paths[`/tappify/${family}/${operation}`] = called({
      method: 'post',
      tag: label,
      id: camel,
      summary: sentence(words(operation)),
      description: (
        describe(shape) ??
        describe(io.input) ??
        describe(io.output) ??
        `The ${words(operation)} operation.`
      ).replace(/^`POST [^`]+`: /, ''),
      input: io.input,
      output: io.output,
    });
  }
}

const tappify = [{ url: TAPPIFY_ORIGIN, description: 'Tappify' }];

const collection = named(
  'collection',
  'A storage collection the manifest declares.',
);
const installId = named('installId', 'The install id from the token.');
const documentId = named('id', 'The document id.');

paths['/api/v1/extensions/hooks/{extensionId}/{installId}'] = {
  servers: tappify,
  post: {
    operationId: 'sendEvent',
    tags: ['Calls you make'],
    summary: 'Send an event',
    description:
      "Posts one of the webhook events the manifest declares. Sign the exact bytes you send: the signature is the lowercase hex HMAC-SHA-256 of the raw body under the install's inbound signing secret.",
    security: [],
    parameters: [
      named('extensionId', 'The extension id from the manifest.'),
      installId,
      {
        name: 'X-Tappify-Signature',
        in: 'header',
        required: true,
        description: 'Hex HMAC-SHA-256 of the raw request body.',
        schema: { type: 'string', pattern: '^[0-9a-f]{64}$' },
      },
    ],
    requestBody: jsonBody(protocol.webhookEnvelope),
    responses: {
      '2XX': answer('Accepted.'),
      default: answer('Refused, with the reason in the body.'),
    },
  },
};

const storageBase =
  '/api/v1/extensions/installs/{installId}/server/storage/{collection}';

paths[storageBase] = {
  servers: tappify,
  get: {
    operationId: 'listDocuments',
    tags: ['Calls you make'],
    summary: 'List documents',
    description:
      'Reads one page of a collection, with the install token of the call you are handling. The token lasts five minutes, so read while you handle the call.',
    security: INSTALL_TOKEN,
    parameters: [
      installId,
      collection,
      {
        name: 'limit',
        in: 'query',
        required: false,
        schema: { type: 'integer', minimum: 1 },
      },
      {
        name: 'cursor',
        in: 'query',
        required: false,
        schema: { type: 'string' },
      },
    ],
    responses: {
      '200': answer('One page of documents.', protocol.storagePage),
      default: answer('Refused, with the reason in the body.'),
    },
  },
};

paths[`${storageBase}/{id}`] = {
  servers: tappify,
  get: {
    operationId: 'getDocument',
    tags: ['Calls you make'],
    summary: 'Read a document',
    description: 'Answers the document, or an empty body when there is none.',
    security: INSTALL_TOKEN,
    parameters: [installId, collection, documentId],
    responses: {
      '200': answer('The document.', protocol.storageDocument),
      default: answer('Refused, with the reason in the body.'),
    },
  },
  put: {
    operationId: 'putDocument',
    tags: ['Calls you make'],
    summary: 'Write a document',
    description:
      'Replaces the document under that id. Accepted only while you handle an action the owner approved.',
    security: INSTALL_TOKEN,
    parameters: [installId, collection, documentId],
    requestBody: jsonBody({ type: 'object' }),
    responses: {
      '2XX': answer('Written.'),
      default: answer('Refused, with the reason in the body.'),
    },
  },
  delete: {
    operationId: 'deleteDocument',
    tags: ['Calls you make'],
    summary: 'Delete a document',
    description:
      'Removes the document under that id. Accepted only while you handle an action the owner approved.',
    security: INSTALL_TOKEN,
    parameters: [installId, collection, documentId],
    responses: {
      '2XX': answer('Removed, or never there.'),
      default: answer('Refused, with the reason in the body.'),
    },
  },
};

const error = ref('ErrorBody');
const codes = (...names: (keyof typeof SERVER_ERROR_CODES)[]): string =>
  names.map(name => `\`${SERVER_ERROR_CODES[name]}\``).join(', ');

const document = {
  openapi: '3.1.0',
  info: {
    title: 'Tappify extension server protocol',
    version: readVersion(),
    description: [
      'The HTTP routes Tappify calls on an extension server, and the calls a server makes back.',
      'Implement the routes for the contributions your manifest declares, in any language.',
      '`@tappify/extension-sdk/server` is one implementation of this document.',
      '',
      `Every call but health carries an install token: an RS256 JWT with the audience \`ext:<extension id>\`, signed by the keys at ${DEFAULT_JWKS_URL}, that lasts five minutes.`,
      'Tappify waits 30 seconds for an answer, never follows a redirect, and sends and accepts at most 1 MB.',
    ].join('\n'),
  },
  servers: [
    {
      url: '{baseUrl}',
      description: 'Your server, at the `server.baseUrl` the manifest declares',
      variables: { baseUrl: { default: 'https://extension.example.com' } },
    },
  ],
  tags: [
    { name: 'Core' },
    { name: 'Assistant' },
    ...Object.values(FAMILY_LABELS).map(name => ({ name })),
    {
      name: 'Calls you make',
      description: 'Routes on Tappify that an extension server calls.',
    },
  ],
  paths,
  components: {
    securitySchemes: {
      installToken: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        description: `An install token. Verify the RS256 signature against ${DEFAULT_JWKS_URL}, the expiry, and that the audience is \`ext:<extension id>\`.`,
      },
    },
    parameters: {
      EventId: {
        name: 'X-Tappify-Event-Id',
        in: 'header',
        required: true,
        description:
          'An id for this call, sent on every route but health. It is usually new on every attempt, so do not rely on it alone to detect a repeated event.',
        schema: { type: 'string' },
      },
    },
    responses: {
      BadRequest: answer(
        `The call cannot be handled as sent: ${codes('EVENT_ID_MISSING', 'BODY_INVALID')}, or a code of your own.`,
        error,
      ),
      Unauthorized: answer(
        `The install token is missing or does not verify: ${codes('TOKEN_MISSING', 'TOKEN_INVALID', 'TOKEN_AUDIENCE')}.`,
        error,
      ),
      NotFound: answer(
        `Nothing answers this path: ${codes('ROUTE_UNKNOWN', 'HANDLER_MISSING')}.`,
        error,
      ),
      TooLarge: answer(
        `The body is over 1 MB: ${codes('BODY_TOO_LARGE')}.`,
        error,
      ),
      Failure: answer(
        `Any other failure. Answer a code of your own with a 4xx, and ${codes('INTERNAL_ERROR')} with a 500 for anything unexpected.`,
        error,
      ),
    },
    schemas: {
      ...schemas,
      HostEventName: { type: 'string', enum: [...EVENTS] },
      TappifyClaims: resolveRef(protocol.claims, 'claims'),
    },
  },
};

function readVersion(): string {
  const manifest: unknown = JSON.parse(
    readFileSync(resolve(root, 'package.json'), 'utf8'),
  );
  const version = isRecord(manifest) ? manifest.version : undefined;
  if (typeof version !== 'string')
    throw new Error('package.json has no version');
  return version.split('.')[0] ?? version;
}

prune(document, document.components.schemas, ['TappifyClaims']);

// The commit hook formats JSON, so the file is written the way it is committed.
const text = await format(JSON.stringify(document, null, 2), {
  ...(await resolveConfig(sdkTarget)),
  parser: 'json',
});
const targets = existsSync(join(docsRoot, 'docs.json'))
  ? [sdkTarget, docsTarget]
  : [sdkTarget];

for (const target of targets) {
  if (check) {
    const current = existsSync(target) ? readFileSync(target, 'utf8') : '';
    if (current !== text) {
      throw new Error(
        `${target} is out of date. Run \`pnpm build:openapi\` and commit the result.`,
      );
    }
    continue;
  }
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, text);
  process.stdout.write(`${target}\n`);
}
