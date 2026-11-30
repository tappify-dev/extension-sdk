import { describe, expect, expectTypeOf, it } from 'vitest';
import type {
  ActionId,
  GenerationId,
  GenerationInput,
  GenerationOutput,
  Tap,
  TapBrandResult,
  TapChatCard,
  TapConnectedMetricsResult,
  TapFilters,
  TapProcedureName,
  TapPurchaseLink,
  TapPurchasesResult,
  TapQuery,
  TapResult,
  TapSettingsValues,
  TapSingleton,
  TapStorage,
  TelemetryEvent,
} from '../../src/client/types';

describe('bridge types', () => {
  it('narrows a data result by its query kind', () => {
    expectTypeOf<TapResult<{ kind: 'project' }>>().toHaveProperty('apps');
    expectTypeOf<TapResult<{ kind: 'keywords' }>>().toHaveProperty('keywords');
    expectTypeOf<
      TapResult<{ kind: 'purchases' }>
    >().toEqualTypeOf<TapPurchasesResult>();
  });

  it('types the connected-metrics and brand queries', () => {
    expectTypeOf<
      TapResult<{ kind: 'connected-metrics'; period: '30d' }>
    >().toEqualTypeOf<TapConnectedMetricsResult>();
    expectTypeOf<
      TapResult<{ kind: 'brand' }>
    >().toEqualTypeOf<TapBrandResult>();
  });

  it('exposes tap.ai.generate and tap.search', () => {
    expectTypeOf<Tap['ai']['generate']>().returns.resolves.toBeUnknown();
    expectTypeOf<Tap['search']>().toEqualTypeOf<Record<string, string>>();
    expectTypeOf<GenerationId>().toEqualTypeOf<string>();
    expectTypeOf<GenerationInput<'draft_deck'>>().toBeUnknown();
    expectTypeOf<GenerationOutput<'draft_deck'>>().toBeUnknown();
  });

  it('uses the product and resource IDs as the link input and receipt', () => {
    expectTypeOf<TapPurchaseLink>().toEqualTypeOf<{
      productId: string;
      resourceType: string;
      resourceId: string;
    }>();
    expectTypeOf<Tap['products']['link']>().toEqualTypeOf<
      (input: TapPurchaseLink) => Promise<TapPurchaseLink>
    >();
  });

  it('falls back to permissive shapes without a generated augmentation', () => {
    expectTypeOf<TapProcedureName>().toEqualTypeOf<string>();
    expectTypeOf<ActionId>().toEqualTypeOf<string>();
    expectTypeOf<TelemetryEvent>().toEqualTypeOf<string>();
    expectTypeOf<TapSettingsValues>().toEqualTypeOf<Record<string, unknown>>();
    expectTypeOf<TapStorage>().toEqualTypeOf<
      Record<
        string,
        | TapSingleton<unknown>
        | import('../../src/client/types').TapCollection<unknown>
      >
    >();
  });

  it('models the filters the host page owns', () => {
    const filters: TapFilters = {
      range: { from: '2026-08-01', to: '2026-09-01', preset: '30d' },
      platform: 'all',
      country: 'all',
    };

    expect(filters.range.preset).toBe('30d');
  });

  it('models every host card the assistant can draw', () => {
    const cards: TapChatCard[] = [
      { type: 'value', label: 'Installs', value: 1200, delta: 0.12 },
      {
        type: 'series',
        label: 'Installs',
        points: [{ at: '2026-09-01', value: 3 }],
      },
      {
        type: 'table',
        columns: [{ key: 'term', label: 'Term' }],
        rows: [{ term: 'photo' }],
      },
      { type: 'list', items: [{ id: '1', label: 'One' }] },
      {
        type: 'comparison',
        label: 'Release 4.2 vs 4.1',
        left: { label: '4.2', value: 10 },
        right: { label: '4.1', value: 8 },
      },
    ];

    expect(cards).toHaveLength(5);
  });

  it('requires every Tap member the spec lists', () => {
    expectTypeOf<Tap>().toHaveProperty('extension');
    expectTypeOf<Tap>().toHaveProperty('env');
    expectTypeOf<Tap>().toHaveProperty('host');
    expectTypeOf<Tap>().toHaveProperty('auth');
    expectTypeOf<Tap>().toHaveProperty('project');
    expectTypeOf<Tap>().toHaveProperty('filters');
    expectTypeOf<Tap>().toHaveProperty('theme');
    expectTypeOf<Tap>().toHaveProperty('locale');
    expectTypeOf<Tap>().toHaveProperty('timezone');
    expectTypeOf<Tap>().toHaveProperty('format');
    expectTypeOf<Tap>().toHaveProperty('nav');
    expectTypeOf<Tap>().toHaveProperty('data');
    expectTypeOf<Tap>().toHaveProperty('products');
    expectTypeOf<Tap>().toHaveProperty('server');
    expectTypeOf<Tap>().toHaveProperty('state');
    expectTypeOf<Tap>().toHaveProperty('ui');
    expectTypeOf<Tap>().toHaveProperty('context');
    expectTypeOf<Tap>().toHaveProperty('params');
    expectTypeOf<Tap>().toHaveProperty('storage');
    expectTypeOf<Tap>().toHaveProperty('telemetry');
    expectTypeOf<Tap>().toHaveProperty('actions');
    expectTypeOf<Tap>().toHaveProperty('invalidate');
    expectTypeOf<Tap>().toHaveProperty('__portal');
    expectTypeOf<Tap>().toHaveProperty('__subscribe');
  });

  it('accepts every query kind the data API serves', () => {
    const queries: TapQuery[] = [
      { kind: 'project' },
      {
        kind: 'series',
        metric: 'downloads',
        range: { from: '2026-08-01', to: '2026-09-01' },
      },
      { kind: 'keywords' },
      { kind: 'listing' },
      { kind: 'reviews', range: { from: '2026-08-01', to: '2026-09-01' } },
      { kind: 'crashes', range: { from: '2026-08-01', to: '2026-09-01' } },
      { kind: 'revenue', range: { from: '2026-08-01', to: '2026-09-01' } },
      { kind: 'purchases' },
      { kind: 'metrics', period: '30d' },
      { kind: 'connected-metrics', period: '30d' },
      { kind: 'brand' },
    ];

    expect(queries.map(query => query.kind)).toEqual([
      'project',
      'series',
      'keywords',
      'listing',
      'reviews',
      'crashes',
      'revenue',
      'purchases',
      'metrics',
      'connected-metrics',
      'brand',
    ]);
  });
});
