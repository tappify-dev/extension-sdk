import type {
  DataQueryKind,
  HostEventName,
  HostPage,
  ScopeKey,
  SlotId,
} from '../manifest/constants';
import type { StandardMetricKey } from '../manifest/standard-metrics';

export type { DataQueryKind, HostEventName, HostPage, ScopeKey, SlotId };

/** The extension's storage collections, keyed by collection name. */
export interface TapStorageMap {}
/** The extension's procedures, each with its `input` and `output` type. */
export interface TapProcedureMap {}
/** The extension's generations, each with its `input` and `output` type. */
export interface TapGenerationMap {}
/** The extension's actions, each with its `input` type. */
export interface TapActionMap {}
/** The extension's assistant tools, each with its `input` type. */
export interface TapToolMap {}
/** The extension's assistant prompts, each with its `input` type. */
export interface TapPromptMap {}
/** The extension's webhook events, keyed by event name and payload type. */
export interface TapWebhookMap {}
/** The payload types for the Tappify events the extension subscribes to. */
export interface TapHostEventMap {}
/** The telemetry event names declared by the extension. */
export interface TapTelemetryEvents {}
/** The value shape declared by the extension's settings schema. */
export interface TapSettings {}
/** The credential values declared by the extension's connector. */
export interface TapCredentials {}

/** One of the two stores an owner's app ships to. */
export type TapPlatform = 'ios' | 'android';
/** The platform the owner's filter bar is set to, or `all` for both. */
export type TapPlatformFilter = TapPlatform | 'all';

/** The dates a read covers, as the host's filter bar holds them. */
export interface TapDateRange {
  /** Inclusive start, as `YYYY-MM-DD`. */
  from: string;
  /** Inclusive end, as `YYYY-MM-DD`. */
  to: string;
  /** Set when the owner picked one of the preset ranges rather than dates. */
  preset?: '7d' | '30d' | '90d';
}

/** The filter bar above the surface a mount renders in. */
export interface TapFilters {
  range: TapDateRange;
  platform: TapPlatformFilter;
  /** An ISO country code, or `all` when the owner has not narrowed to one. */
  country: string;
}

/** One of the owner's apps, as one store knows it. */
export interface TapApp {
  id: string;
  name: string;
  platform: TapPlatform;
  /** The numeric App Store id on iOS, the package name on Android. */
  storeId: string;
  bundleId: string | null;
}

/** One version of an owner's app, as the store reports it. */
export interface TapRelease {
  id: string;
  version: string;
  build: string | null;
  platform: TapPlatform;
  /** The store's own state string, such as `ready_for_sale` or `published`. */
  state: string;
  /**
   * When the store created the version. The type allows `null`, but the host
   * always sends a timestamp today.
   */
  shippedAt: string | null;
}

/** One term in the owner's tracked keyword set, on one platform and country. */
export interface TapKeyword {
  id: string;
  term: string;
  platform: TapPlatform;
  country: string;
  /** The rank the app holds for the term, or `null` when it does not rank. */
  position: number | null;
  /**
   * Tappify's own traffic score for the term, on a 1 to 10 scale, or `null` when
   * the term has not been scored. It is not a figure a store publishes: the host
   * hands over the raw score, while Tappify's own surfaces rescale it to 0 to 100
   * before drawing it.
   */
  popularity: number | null;
}

/** The store metadata for one app, in one country and locale. */
export interface TapListing {
  platform: TapPlatform;
  country: string;
  locale: string;
  title: string;
  subtitle: string | null;
  description: string;
  /** The keyword field as the store holds it, split into terms. */
  keywords: string[];
  updatedAt: string;
}

/** One store review of the owner's app. */
export interface TapReview {
  id: string;
  platform: TapPlatform;
  country: string;
  /** One to five stars. */
  rating: number;
  title: string | null;
  body: string;
  author: string | null;
  submittedAt: string;
  /** Whether the owner has answered the review. */
  replied: boolean;
}

/** One crash group, with how often it has been seen. */
export interface TapCrashIssue {
  id: string;
  title: string;
  count: number;
  build: string | null;
  firstSeenAt: string;
  lastSeenAt: string;
}

/** One day of a series. */
export interface TapSeriesPoint {
  /** The day, as `YYYY-MM-DD`. */
  at: string;
  value: number;
}

/** The metrics a `series` query can ask for. */
export type TapSeriesMetric =
  | 'downloads'
  | 'impressions'
  | 'page_views'
  | 'conversion_rate';

/**
 * A read `tap.data.query` and `useTapQuery` accept, one member per kind of
 * Tappify data.
 */
export type TapQuery =
  | { kind: 'project' }
  | {
      kind: 'series';
      metric: TapSeriesMetric;
      range: TapDateRange;
      platform?: TapPlatform;
    }
  | { kind: 'keywords' }
  | { kind: 'listing' }
  | { kind: 'reviews'; range: TapDateRange }
  | { kind: 'crashes'; range: TapDateRange }
  | { kind: 'revenue'; range: TapDateRange }
  | { kind: 'purchases' }
  | { kind: 'metrics'; period: TapMetricsPeriod; platform?: TapPlatform }
  | {
      kind: 'connected-metrics';
      period: TapMetricsPeriod;
      platform?: TapPlatform;
    }
  | { kind: 'brand' }
  | { kind: 'members' };

/** The period a `metrics` or `connected-metrics` query covers, ending yesterday in UTC. */
export type TapMetricsPeriod = '7d' | '30d' | '90d';

/** What a `project` query answers with. */
export interface TapProjectResult {
  project: { id: string; name: string; platforms: TapPlatform[] };
  apps: TapApp[];
  releases: TapRelease[];
}

/** What a `series` query answers with. */
export interface TapSeriesResult {
  metric: TapSeriesMetric;
  /** `ratio` for `conversion_rate`, `count` for the other three metrics. */
  unit: 'count' | 'ratio';
  points: TapSeriesPoint[];
}

/** What a `keywords` query answers with. */
export interface TapKeywordsResult {
  keywords: TapKeyword[];
}

/** What a `listing` query answers with. */
export interface TapListingResult {
  listings: TapListing[];
}

/** What a `reviews` query answers with. */
export interface TapReviewsResult {
  /** The newest first, at most 200 of them. */
  reviews: TapReview[];
  /** The mean rating of the reviews the answer carries, or 0 when it carries none. */
  averageRating: number;
  /**
   * How many reviews the answer carries, which is `reviews.length` today: the
   * host reads at most 200 rows and counts what it returned, so this is not the
   * number of reviews in the range.
   */
  total: number;
  /**
   * Every review Tappify has synced for the project, whatever range or country
   * the query asked for. `averageRating` is null when there are none.
   */
  allTime: { count: number; averageRating: number | null };
}

/** What a `crashes` query answers with. */
export interface TapCrashesResult {
  /**
   * The percentage of users who did not hit a crash, between 0 and 100, taken
   * from the most recently measured crash group. `100` when nothing has been
   * measured yet.
   */
  crashFreeRate: number;
  /** The project's crash groups, the most affected first, at most 100 of them. */
  issues: TapCrashIssue[];
}

/** What a `revenue` query answers with. */
export interface TapRevenueResult {
  currency: string;
  /**
   * Monthly recurring revenue in the major unit of `currency`, so `41200` is
   * 41,200 dollars and not 412 dollars. Summed across the project's apps from
   * each one's latest subscription metric, which is not narrowed by the range.
   */
  mrr: number;
  /** How many refunded units fell in the range, across the project's apps. */
  refunds: number;
  points: TapSeriesPoint[];
}

/** An in-app purchase or subscription in the installed project's catalogue. */
export interface TapPurchaseProduct {
  /** The stable Tappify UUID to pass as `productId` to `tap.products.link`. */
  id: string;
  /** The product identifier configured for the store. */
  productId: string;
  kind: 'in-app-purchase' | 'subscription';
  name: string;
  status: 'active' | 'provisioning';
}

/** The catalogue across the project's apps, returned with `purchases:read`. */
export interface TapPurchasesResult {
  products: TapPurchaseProduct[];
}

/** One metric this install's connector has synced, for one store. */
export interface TapSyncedMetric {
  /** The standard metric key, such as `subscriptions.mrr`, or the manifest's own key for a metric with no `standard`. */
  key: string;
  label: string;
  /** What the metric measures, in a sentence. Empty for a metric with no `standard` key. */
  definition: string;
  unit: 'count' | 'ratio' | 'currency' | 'seconds' | 'bytes';
  /** `all` when the connector does not split the metric by store. */
  platform: 'all' | TapPlatform;
  /** The currency of a `currency` metric, `null` for every other unit. */
  currency: string | null;
  /** The period's value by the metric's own rule, `null` before any sync. */
  total: number | null;
  /** The same value for the period just before this one. */
  previousTotal: number | null;
  /** `percent` is `null` when the previous period was zero or unmeasured. */
  change: { absolute: number | null; percent: number | null };
  lastSyncedAt: string | null;
  /** Whether the last sync is older than the connector's schedule allows. */
  stale: boolean;
  /** One point per UTC day that has a value. */
  points: TapSeriesPoint[];
}

/**
 * What a `metrics` query answers with: every metric this install's own
 * connector has synced, read from Tappify rather than from the provider.
 *
 * @remarks
 * It needs the `metrics:write` scope the connector already holds. A metric the
 * manifest declares without a `standard` key is included under its own key and
 * label; a counter totals the period and a gauge takes its latest value.
 */
export interface TapMetricsResult {
  range: { from: string; to: string };
  metrics: TapSyncedMetric[];
}

/** A metric synced by an installed connector on this project. */
export interface TapConnectedMetric extends TapSyncedMetric {
  /** The standard key this metric reports, or null for a metric the connector defined itself. */
  standard: StandardMetricKey | null;
  source: { extensionId: string; name: string };
  /** True for the connector Tappify's own features read this key from. Always false when `standard` is null. */
  primary: boolean;
}

/**
 * What a `connected-metrics` query answers with. Needs the `metrics:read` scope.
 *
 * @example
 * ```ts
 * import { useTapQuery } from '@tappify/extension-sdk';
 *
 * function usePrimaryMetrics() {
 *   const { data } = useTapQuery({ kind: 'connected-metrics', period: '30d' });
 *   return data?.metrics.filter(metric => metric.primary) ?? [];
 * }
 * ```
 */
export interface TapConnectedMetricsResult {
  range: { from: string; to: string };
  metrics: TapConnectedMetric[];
}

/** The project brand color in each theme. */
export interface TapBrandColor {
  light: string | null;
  dark: string | null;
}

/**
 * What a `brand` query answers with. Needs the `brand:read` scope.
 *
 * @example
 * ```ts
 * import { useTapQuery, useTapTheme } from '@tappify/extension-sdk';
 *
 * function useBrandAccent() {
 *   const { mode } = useTapTheme();
 *   const { data } = useTapQuery({ kind: 'brand' });
 *   return data?.colors.accent[mode] ?? null;
 * }
 * ```
 */
export interface TapBrandResult {
  colors: Record<'primary' | 'accent' | 'background' | 'text', TapBrandColor>;
  fonts: { heading: string | null; body: string | null };
  cornerRadius: number | null;
  icon: { url: string } | null;
  logo: { url: string } | null;
  logoDark: { url: string } | null;
}

/** One person in the workspace, as a `members` query lists them. */
export interface TapMember {
  /** The person's first and last name as they set them in Tappify. */
  name: string;
  /** Their access level in the workspace, such as `owner`, `admin` or `member`. */
  role: string;
}

/**
 * What a `members` query answers with: the active people in the workspace who
 * have set a name, owners and admins first. Needs the `members:read` scope, and
 * carries no email address or photo.
 *
 * @example
 * ```ts
 * import { useTapQuery } from '@tappify/extension-sdk';
 *
 * function useFounderNames(): string[] {
 *   const { data } = useTapQuery({ kind: 'members' });
 *   return (data?.members ?? [])
 *     .filter(member => member.role === 'owner')
 *     .map(member => member.name);
 * }
 * ```
 */
export interface TapMembersResult {
  members: TapMember[];
}

/** The input and receipt for linking an extension resource to a product. */
export interface TapPurchaseLink {
  /** The catalogue product's `id`. */
  productId: string;
  /** A resource category your extension defines, such as `paywall`. */
  resourceType: string;
  /** The ID of the resource in your extension. */
  resourceId: string;
}

/**
 * The result type a query of kind `Q` answers with, which is what
 * `tap.data.query` and `useTapQuery` return for it.
 */
export type TapResult<Q extends TapQuery> = Q extends { kind: 'project' }
  ? TapProjectResult
  : Q extends { kind: 'series' }
    ? TapSeriesResult
    : Q extends { kind: 'keywords' }
      ? TapKeywordsResult
      : Q extends { kind: 'listing' }
        ? TapListingResult
        : Q extends { kind: 'reviews' }
          ? TapReviewsResult
          : Q extends { kind: 'crashes' }
            ? TapCrashesResult
            : Q extends { kind: 'revenue' }
              ? TapRevenueResult
              : Q extends { kind: 'purchases' }
                ? TapPurchasesResult
                : Q extends { kind: 'metrics' }
                  ? TapMetricsResult
                  : Q extends { kind: 'connected-metrics' }
                    ? TapConnectedMetricsResult
                    : Q extends { kind: 'brand' }
                      ? TapBrandResult
                      : Q extends { kind: 'members' }
                        ? TapMembersResult
                        : never;

/**
 * The handle `tap.storage.<name>` exposes for a singleton collection, which holds
 * one document per scope key.
 *
 * @remarks
 * A collection is a singleton when the manifest declares it with `singleton` set
 * to `true`. Every call needs the `storage:write` scope, `get` included.
 */
export interface TapSingleton<T> {
  /** Resolves to `null` until the document has been written once. */
  get(): Promise<T | null>;
  /** Replaces the whole document. */
  set(document: T): Promise<void>;
  /** Merges the fields into the document and resolves to the merged document. */
  patch(partial: Partial<T>): Promise<T>;
}

/**
 * The handle `tap.storage.<name>` exposes for an id-keyed collection, which holds
 * many documents under ids you choose.
 *
 * @remarks
 * A collection is id-keyed when the manifest leaves `singleton` off. Every call
 * needs the `storage:write` scope, `list` and `get` included.
 */
export interface TapCollection<T> {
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

/**
 * The `tap.storage` object, with one handle per collection the manifest
 * declares, read from the `TapStorageMap` augmentation.
 */
export type TapStorage = keyof TapStorageMap extends never
  ? Record<string, TapSingleton<unknown> | TapCollection<unknown>>
  : {
      [K in keyof TapStorageMap]: TapStorageMap[K] extends {
        kind: 'singleton';
        document: infer D;
      }
        ? TapSingleton<D>
        : TapStorageMap[K] extends { kind: 'collection'; document: infer D }
          ? TapCollection<D>
          : never;
    };

/**
 * The names of the singleton collections in the `TapStorageMap` augmentation,
 * which is what `useTapStorage` accepts.
 */
export type TapSingletonName = keyof TapStorageMap extends never
  ? string
  : Extract<
      {
        [K in keyof TapStorageMap]: TapStorageMap[K] extends {
          kind: 'singleton';
        }
          ? K
          : never;
      }[keyof TapStorageMap],
      string
    >;

/**
 * The document type collection `C` holds, read from the `TapStorageMap`
 * augmentation.
 */
export type TapSingletonDocument<C extends TapSingletonName> =
  C extends keyof TapStorageMap
    ? TapStorageMap[C] extends { document: infer D }
      ? D
      : unknown
    : unknown;

type TapProcedureEntries = keyof TapProcedureMap extends never
  ? Record<string, { input: unknown; output: unknown }>
  : TapProcedureMap;

/**
 * The procedure names in the `TapProcedureMap` augmentation, which is what
 * `useTapServer` and `tap.invalidate` accept.
 */
export type TapProcedureName = Extract<keyof TapProcedureEntries, string>;

/**
 * The input type procedure `N` takes, read from the `TapProcedureMap`
 * augmentation.
 */
export type TapProcedureInput<N extends TapProcedureName> =
  (TapProcedureEntries[N] & { input: unknown })['input'];

/**
 * The output type procedure `N` resolves to, read from the `TapProcedureMap`
 * augmentation.
 */
export type TapProcedureOutput<N extends TapProcedureName> =
  (TapProcedureEntries[N] & { output: unknown })['output'];

/**
 * The `tap.server` object, with one call per procedure in the
 * `TapProcedureMap` augmentation.
 */
export type TapProcedures = {
  [N in TapProcedureName]: (
    input: TapProcedureInput<N>,
  ) => Promise<TapProcedureOutput<N>>;
};

type TapGenerationEntries = keyof TapGenerationMap extends never
  ? Record<string, { input: unknown; output: unknown }>
  : TapGenerationMap;

/** The generation ids declared in the `TapGenerationMap` augmentation. */
export type GenerationId = Extract<keyof TapGenerationEntries, string>;

/** The input type generation `G` takes. */
export type GenerationInput<G extends GenerationId> =
  (TapGenerationEntries[G] & { input: unknown })['input'];

/** The output type generation `G` resolves to. */
export type GenerationOutput<G extends GenerationId> =
  (TapGenerationEntries[G] & { output: unknown })['output'];

/** The error codes a generation can return in a `TapServerError`. */
export type TapAiErrorCode =
  | 'AI_NOT_INCLUDED'
  | 'AI_LIMIT_REACHED'
  | 'AI_DISABLED'
  | 'AI_SUSPENDED'
  | 'GENERATION_FAILED';

/**
 * The action names in the `TapActionMap` augmentation, which is what
 * `tap.actions.run` and the handler's `actions` table accept.
 */
export type ActionId = keyof TapActionMap extends never
  ? string
  : Extract<keyof TapActionMap, string>;

/**
 * The input type action `A` takes, read from the `TapActionMap` augmentation.
 */
export type ActionInput<A extends ActionId> = A extends keyof TapActionMap
  ? TapActionMap[A] extends { input: infer I }
    ? I
    : unknown
  : unknown;

/**
 * The tool names in the `TapToolMap` augmentation, which is what the handler's
 * `tools` table accepts.
 */
export type ToolId = keyof TapToolMap extends never
  ? string
  : Extract<keyof TapToolMap, string>;

/** The input type tool `T` takes, read from the `TapToolMap` augmentation. */
export type ToolInput<T extends ToolId> = T extends keyof TapToolMap
  ? TapToolMap[T] extends { input: infer I }
    ? I
    : unknown
  : unknown;

/** The prompt names in the `TapPromptMap` augmentation. */
export type PromptId = keyof TapPromptMap extends never
  ? string
  : Extract<keyof TapPromptMap, string>;

/**
 * The input type prompt `P` takes, read from the `TapPromptMap` augmentation.
 */
export type PromptInput<P extends PromptId> = P extends keyof TapPromptMap
  ? TapPromptMap[P] extends { input: infer I }
    ? I
    : Record<string, never>
  : Record<string, unknown>;

/**
 * The webhook event names in the `TapWebhookMap` augmentation, which is what
 * `sendEvent` accepts.
 */
export type WebhookName = keyof TapWebhookMap extends never
  ? string
  : Extract<keyof TapWebhookMap, string>;

/**
 * The payload type webhook event `E` carries, read from the `TapWebhookMap`
 * augmentation.
 */
export type WebhookPayload<E extends WebhookName> =
  E extends keyof TapWebhookMap ? TapWebhookMap[E] : Record<string, unknown>;

/**
 * Every Tappify event name with the payload it carries, narrowed by the
 * `TapHostEventMap` augmentation and permissive for the rest.
 */
export type TapHostEvents = Omit<
  Record<HostEventName, Record<string, unknown>>,
  keyof TapHostEventMap
> &
  TapHostEventMap;

/**
 * The telemetry names in the `TapTelemetryEvents` augmentation, which is what
 * `tap.telemetry.event` accepts.
 */
export type TelemetryEvent = keyof TapTelemetryEvents extends never
  ? string
  : Extract<keyof TapTelemetryEvents, string>;

/**
 * The settings document, typed by the `TapSettings` augmentation, as
 * `TapSettingsProps` carries it and the server reads it from `documents`.
 */
export type TapSettingsValues = keyof TapSettings extends never
  ? Record<string, unknown>
  : TapSettings;

/**
 * The credential values Tappify passes to the server, typed by the
 * `TapCredentials` augmentation.
 */
export type TapCredentialValues = keyof TapCredentials extends never
  ? Record<string, string>
  : TapCredentials;

/** How much room the mount has: a slot, the expand panel, or a whole page. */
export type TapSize = 'slot' | 'panel' | 'page';
/** Which of the host's three toast styles `tap.ui.toast` raises. */
export type TapToastTone = 'neutral' | 'success' | 'error';
/**
 * A path `tap.nav.push` accepts: absolute under `/projects`, or relative to the
 * extension's own pages.
 */
export type TapPath = `/${string}`;

/** What the host's confirmation dialog shows for `tap.ui.confirm`. */
export interface TapConfirmOptions {
  title: string;
  body?: string;
  /** Labels the confirming button. The host labels it when this is left out. */
  confirmLabel?: string;
  /** Draws the confirming button in the host's destructive styling. */
  destructive?: boolean;
}

/** One column of a `table` card sent to chat through `tap.ui.openInChat`. */
export interface TapTableColumn {
  /** The key to read from each row object. */
  key: string;
  label: string;
}

/** One side of a `comparison` card sent through `tap.ui.openInChat`. */
export interface TapComparisonSide {
  label: string;
  value: string | number;
}

/** A card `tap.ui.openInChat` sends to the owner's chat, one member per shape. */
export type TapChatCard =
  | { type: 'value'; label: string; value: string | number; delta?: number }
  | { type: 'series'; label: string; points: TapSeriesPoint[] }
  | {
      type: 'table';
      columns: TapTableColumn[];
      rows: Record<string, unknown>[];
    }
  | {
      type: 'list';
      items: { id: string; label: string; description?: string }[];
    }
  | {
      type: 'comparison';
      label: string;
      left: TapComparisonSide;
      right: TapComparisonSide;
    };

/**
 * What `tap.actions.run` resolves to: the run the owner approves or rejects on
 * the host's approval card.
 */
export interface TapActionRun {
  id: string;
  actionId: ActionId;
  status: 'pending' | 'approved' | 'rejected' | 'succeeded' | 'failed';
  requestedAt: string;
}

/**
 * The `tap.format` helpers, which format in `tap.locale` and `tap.timezone` so a
 * number or a date reads the way the rest of the host reads.
 *
 * @remarks
 * The host takes both from the browser. The testing mock does not: it formats in
 * `en-US` and UTC so an expected string does not move with the machine running the
 * test, and its `date` and `relative` answer differently from the host's. `date`
 * ignores `style` and returns `YYYY-MM-DD`, and `relative` returns a whole ISO
 * timestamp rather than a phrase. Assert on your own formatting, not on either of
 * those two strings.
 */
export interface TapFormatters {
  /** Groups digits the way the owner's locale does. */
  number(value: number, options?: Intl.NumberFormatOptions): string;
  /** `code` is an ISO currency code, such as `USD`. */
  currency(value: number, code: string): string;
  /**
   * Formats the date alone, with no time part. In the host, `long` is the only
   * style that changes anything: every other value renders the medium form.
   */
  date(value: string | Date, style?: 'short' | 'long'): string;
  /** In the host, the distance from now in whole days, such as `3 days ago`. */
  relative(value: string | Date): string;
}

/**
 * The channels the host emits a change on, which every slice hook subscribes to.
 *
 * @remarks
 * `state:<key>` and `storage:<collection>` carry the key or the collection name;
 * the rest are fixed. The hooks subscribe through `tap.__subscribe`, so an
 * extension does not name a channel itself.
 */
export type TapChangeKey =
  | 'auth'
  | 'project'
  | 'filters'
  | 'theme'
  | 'size'
  | 'params'
  | 'search'
  | 'context'
  | `state:${string}`
  | `storage:${string}`;

/**
 * The two members of `Tap` the host and the SDK's own hooks use. Extensions do
 * not call these.
 */
export interface TapInternals {
  /**
   * The portal node inside the mount's shadow root, or `null` until the shadow
   * root exists.
   */
  __portal: HTMLElement | null;
  /**
   * The host replaces the member a key names with a new object and only then
   * calls the key's listeners; it never mutates a member in place, because the
   * `useTap*` hooks compare snapshots by reference. Returns an unsubscribe
   * function.
   */
  __subscribe(key: TapChangeKey, listener: () => void): () => void;
}

/**
 * The bridge a mount talks to the host through, which `useTap` returns.
 *
 * @remarks
 * The host replaces `auth`, `project`, `filters`, `theme`, `ui`, `params`, `search` and
 * `context` with new objects rather than mutating them, so the `useTap*` hooks
 * can compare snapshots by reference. Read a value through its hook when the
 * component has to re-render on a change, and through `tap` when it does not.
 *
 * @example
 * ```tsx
 * import { useTap } from '@tappify/extension-sdk';
 * import { Metric } from '@tappify/extension-sdk/ui';
 *
 * function Installs({ count }: { count: number }) {
 *   const tap = useTap();
 *   return <Metric label="Installs" value={tap.format.number(count)} />;
 * }
 * ```
 */
export interface Tap extends TapInternals {
  extension: {
    id: string;
    name: string;
    installId: string;
    /** `null` when the extension is installed on the workspace, not a project. */
    projectId: string | null;
  };
  /** `dev` while the dev server serves the mount, else the install's channel. */
  env: 'dev' | 'sandbox' | 'production';
  host: { version: string; sdkMajors: number[] };
  auth: {
    /** The install token to send to your own server as a bearer token. */
    token: string;
    user: { id: string; role: 'admin' | 'member' };
    organizationId: string;
    scopes: ScopeKey[];
    /** Whether the install granted the scope. */
    can(scope: ScopeKey): boolean;
  };
  project: {
    id: string;
    name: string;
    platforms: TapPlatform[];
    apps: TapApp[];
    releases: TapRelease[];
    keywords: TapKeyword[];
  };
  filters: TapFilters;
  theme: { mode: 'light' | 'dark' };
  locale: string;
  timezone: string;
  format: TapFormatters;
  nav: {
    /** Refused with a toast when the path leaves the project or the extension. */
    push(path: TapPath): void;
    /** Sets the query string on the host's URL; a `null` drops that parameter. */
    setSearch(params: Record<string, string | null>): void;
    /** Opens the owner's settings page for this install. */
    openSettings(): void;
    /**
     * Opens the owner's chat and fills the composer with the prompt. The owner
     * reads it and sends it. Nothing here sends by itself. The context goes
     * under it as JSON on a visible `From <extension name>:` line the owner can
     * edit or delete, cut to 2 KB, the same ceiling every vendor block the
     * assistant reads is held to.
     */
    openChat(prompt: string, context?: Record<string, unknown>): void;
    /** Asks the owner to confirm, then opens the url in a new tab. */
    openExternal(url: string): void;
  };
  data: {
    /** Rejects with `TAP_SCOPE_MISSING` when the query's scope is not granted. */
    query<Q extends TapQuery>(query: Q): Promise<TapResult<Q>>;
    /** Returns an unsubscribe function; call it when the component unmounts. */
    subscribe<E extends keyof TapHostEvents>(
      event: E,
      handler: (payload: TapHostEvents[E]) => void,
    ): () => void;
  };
  products: {
    /**
     * Adds one product association to a resource owned by this install. Linking
     * the same product and resource again returns the same receipt. Rejects
     * with `TAP_SCOPE_MISSING` when `purchases:link` is not granted.
     */
    link(input: TapPurchaseLink): Promise<TapPurchaseLink>;
  };
  server: TapProcedures;
  ai: {
    /**
     * Runs a declared generation on Tappify's model and resolves with its
     * declared output. Rejects with a `TapServerError`.
     *
     * @example
     * ```ts
     * import { useTap } from '@tappify/extension-sdk';
     *
     * function useDraftDeck() {
     *   const tap = useTap();
     *   return (title: string) => tap.ai.generate('draft_deck', { title });
     * }
     * ```
     */
    generate<G extends GenerationId>(
      id: G,
      input: GenerationInput<G>,
    ): Promise<GenerationOutput<G>>;
  };
  state: {
    /**
     * Returns the same reference for the same key until `set` replaces it, so
     * `useTapState` can use the value as a `useSyncExternalStore` snapshot.
     */
    get<T>(key: string): T | undefined;
    /** Notifies every mount of the install that reads the same key. */
    set<T>(key: string, value: T): void;
    /** Returns an unsubscribe function. */
    subscribe(key: string, handler: () => void): () => void;
  };
  ui: {
    size: TapSize;
    /** Raises a host toast; the tone defaults to `neutral`. */
    toast(message: string, tone?: TapToastTone): void;
    /** Resolves to what the owner chose in the host's confirmation dialog. */
    confirm(options: TapConfirmOptions): Promise<boolean>;
    /**
     * Puts the card in the owner's chat, drawn by the host from the values you
     * send. Needs `insights:write`; without it the host fills the composer with
     * a sentence describing the card instead, and the owner sends that.
     */
    openInChat(card: TapChatCard): void;
    /** Opens the widget's expand panel. */
    expand(): void;
    /** Saves the blob to the owner's downloads under that filename. */
    download(blob: Blob, filename: string): void;
    /** Copies the text to the clipboard and toasts that it was copied. */
    copy(text: string): Promise<void>;
  };
  /** What Expand carried in, or the row behind a row action. */
  context: Record<string, unknown>;
  /** A page's route: `pageId`, `path`, and one key per sub-path segment. */
  params: Record<string, string>;
  /** The host URL's query string as last-value-wins pairs. */
  search: Record<string, string>;
  storage: TapStorage;
  telemetry: {
    /** Queued and sent by the host; the call itself does no network work. */
    event(
      name: TelemetryEvent,
      props?: Record<string, string | number | boolean>,
    ): void;
  };
  actions: {
    /**
     * Creates the run and resolves with it as soon as it exists. `status` is
     * `pending` while the owner has still to approve. The host draws the
     * approval card, then reports `succeeded` or `failed` when the owner has turned
     * asking off for this install, which no action-declaring extension can do
     * today. Rejects with a `TapServerError` when the host refuses the run.
     */
    run<A extends ActionId>(
      actionId: A,
      input: ActionInput<A>,
    ): Promise<TapActionRun>;
  };
  /**
   * Drops the cached answers for one procedure, or for everything of yours when
   * the name is left out, across every mount of the install.
   */
  invalidate(name?: TapProcedureName): void;
}

/** The props the host renders a widget entry with. */
export interface TapWidgetProps {
  /** Reserved, and always an empty object today: the host puts nothing in it yet. */
  config: Record<string, unknown>;
}

/** The props the host renders a tab entry with, which carries nothing. */
export type TapTabProps = Record<string, never>;

/** The props the host renders a page entry with. */
export interface TapPageProps {
  /** The same value as `tap.params`: `pageId`, `path`, and one key per segment. */
  params: Record<string, string>;
}

/** The props the host renders a row action entry with. */
export interface TapRowActionProps {
  /** The row the owner opened the action from. */
  row: Record<string, unknown>;
}

/** The props the host renders a settings entry with. */
export interface TapSettingsProps {
  values: TapSettingsValues;
  /**
   * Hands the values to the host, which merges them into the settings document
   * and validates them against the schema the manifest declares.
   */
  onChange(values: TapSettingsValues): void;
}

/** The props the host renders an ad network's detail panel with. */
export interface TapAdsDetailPanelProps {
  /** The ad account the item belongs to, as `list_accounts` returned it. */
  accountId: string;
  /** The level of the item the panel is drawn for. */
  level: 'campaign' | 'ad_group';
  /** The item's id, exactly as your `sync` returned it. */
  itemId: string;
  /** The account's currency, as an ISO 4217 code. */
  currency: string;
  /** Call after your panel changed something on the network, so the host reads it again. */
  onChanged(): void;
}

/** The props the host renders an ad network's create panel with. */
export interface TapAdsCreatePanelProps {
  /** The ad account the new item is created in, as `list_accounts` returned it. */
  accountId: string;
  /** The account's currency, as an ISO 4217 code. */
  currency: string;
  /** Call after an item was created, so the host syncs the account. */
  onCreated(): void;
  /** Call to close the panel without creating anything. */
  onClose(): void;
}
