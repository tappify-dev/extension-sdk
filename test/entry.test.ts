import { describe, expect, it } from 'vitest';
import * as codegen from '../src/codegen';
import * as host from '../src/host';
import * as client from '../src/index';
import * as manifest from '../src/manifest';
import * as server from '../src/server';
import * as testing from '../src/testing';
import * as testingServer from '../src/testing/server';
import * as ui from '../src/ui';
import * as vite from '../src/vite';

describe('public entries', () => {
  it('keeps UI components out of the root client entry', () => {
    expect(Object.keys(client).sort()).toEqual(
      [
        'TAP_ERROR_CODES',
        'TapError',
        'TapServerError',
        'dataQueryKey',
        'installPrefix',
        'procedurePrefix',
        'procedureQueryKey',
        'storageQueryKey',
        'useTap',
        'useTapAuth',
        'useTapContext',
        'useTapFilters',
        'useTapParams',
        'useTapProject',
        'useTapQuery',
        'useTapSearch',
        'useTapServer',
        'useTapSize',
        'useTapState',
        'useTapStorage',
        'useTapTheme',
      ].sort(),
    );
  });

  it('exports the One UI surface from the dedicated UI entry', () => {
    expect(Object.keys(ui).sort()).toEqual(
      [
        'BarChart',
        'Button',
        'Card',
        'CardAction',
        'CardContent',
        'CardDescription',
        'CardFooter',
        'CardHeader',
        'CardTitle',
        'Checkbox',
        'Dialog',
        'DialogBody',
        'DialogClose',
        'DialogContent',
        'DialogDescription',
        'DialogFooter',
        'DialogHeader',
        'DialogTitle',
        'EmptyState',
        'ErrorState',
        'Field',
        'FieldDescription',
        'FieldError',
        'FieldLabel',
        'Funnel',
        'Grid',
        'Input',
        'Inline',
        'KeyValueList',
        'LineChart',
        'Metric',
        'Menu',
        'MetricBand',
        'PageHeader',
        'Panel',
        'SchemaForm',
        'Select',
        'SelectMenu',
        'Skeleton',
        'Stack',
        'Table',
        'TableBody',
        'TableCell',
        'TableHead',
        'TableHeader',
        'TableRow',
        'Tabs',
        'Textarea',
        'cn',
        'dateTicks',
        'schemaFields',
      ].sort(),
    );
  });

  it('exports every vendor server symbol spec §12.1 lists and nothing else', () => {
    expect(Object.keys(server).sort()).toEqual(
      [
        'CHAT_ERROR_CODES',
        'CODE_STORAGE_ERROR_CODES',
        'DEFAULT_JWKS_URL',
        'FIELD_REJECTED',
        'SERVER_ERROR_CODES',
        'TapServerError',
        'createTappifyHandler',
        'fieldRejected',
        'sendCodeStorageEvent',
        'sendEvent',
        'sendWorkEvent',
        'signWebhook',
        'toExpress',
        'toNode',
        'verifyTappifyToken',
      ].sort(),
    );
  });

  it('exports the four host symbols and nothing else', () => {
    expect(Object.keys(host).sort()).toEqual([
      'TapContext',
      'TapHostProvider',
      'collectStyles',
      'createHostQueryClient',
    ]);
  });

  it('exports the build-time surface the CLI and vite config use', () => {
    expect(Object.keys(vite).sort()).toEqual([
      'PREVIEW_REMOTE_ENV',
      'VIRTUAL_PREFIX',
      'collectEntryStyles',
      'inlineCssImports',
      'previewRemote',
      'tappifyExtension',
    ]);
    expect(Object.keys(codegen).sort()).toEqual([
      'GENERATED_HEADER',
      'generateTypes',
    ]);
  });

  it('exports the testing surface spec §12.3 lists and nothing else', () => {
    expect(Object.keys(testing).sort()).toEqual(
      [
        'answerFixtureQuery',
        'brandFixture',
        'connectedMetricsFixture',
        'createTapMock',
        'createTestClient',
        'findAccessibilityViolations',
        'fixtureApps',
        'fixtureCrashes',
        'fixtureKeywords',
        'fixtureListings',
        'fixtureProject',
        'fixtureMetrics',
        'fixturePurchases',
        'fixtureReleases',
        'fixtureRevenue',
        'fixtureReviews',
        'fixtureSeries',
        'fixtures',
        'installHostTheme',
        'membersFixture',
        'registerTapMatchers',
        'renderWithTap',
        'signTestToken',
        'signedCodeStorageEventRequest',
        'signedWorkEventRequest',
        'tapMatchers',
        'testJwks',
        'validateAdsSyncResponse',
        'validateChatConnectResponse',
        'validateChatDestinationsResponse',
        'validateChatDisconnectResponse',
        'validateChatMessageResponse',
        'validateCrashDetails',
        'validateCrashGroupsResult',
        'validateKeywordMetricsResult',
        'validateKeywordSuggestionsResult',
        'validateMetricsResponse',
        'validateToolResponse',
        'workCommentCreatedFixture',
        'workItemDeletedFixture',
        'workStatusChangedFixture',
      ].sort(),
    );
  });

  it('exports the React-free testing surface from the server testing entry', () => {
    expect(Object.keys(testingServer).sort()).toEqual(
      [
        'createTestClient',
        'signTestToken',
        'signedCodeStorageEventRequest',
        'testJwks',
        'validateAdsSyncResponse',
        'validateChatConnectResponse',
        'validateChatDestinationsResponse',
        'validateChatDisconnectResponse',
        'validateChatMessageResponse',
        'validateCrashDetails',
        'validateCrashGroupsResult',
        'validateKeywordMetricsResult',
        'validateKeywordSuggestionsResult',
        'validateMetricsResponse',
        'validateToolResponse',
      ].sort(),
    );
  });

  it('exports the manifest surface every repo shares', () => {
    for (const name of [
      'CARD_KEYS',
      'CATEGORIES',
      'CHARTS',
      'EVENTS',
      'GENERATION_LIMITS',
      'KINDS',
      'PAGES',
      'PAGE_KEYS',
      'QUERY_SCOPES',
      'SCOPES',
      'SCOPE_KEYS',
      'SERVED_SDK_MAJORS',
      'SLOTS',
      'TABLES',
      'TABLE_KEYS',
      'defineManifest',
      'exposeName',
      'findPage',
      'findScope',
      'findTable',
      'generationSchemaIssues',
      'manifestJsonSchema',
      'manifestSchema',
      'remoteName',
      'sdkMajors',
      'slotsForPage',
      'uiContributions',
      'validateManifest',
    ]) {
      expect(manifest).toHaveProperty(name);
    }
  });
});
