export {
  ADS_CHANGES,
  ADS_LEVELS,
  ADS_LEVEL_CHANGES,
  ADS_SHARED_METRICS,
  CARD_KEYS,
  CATEGORIES,
  CHARTS,
  CHAT_DESTINATION_MODES,
  CRASHES_OPERATIONS,
  EVENTS,
  GENERATION_LIMITS,
  KEYWORD_DATA_OPERATIONS,
  KEYWORD_DATA_PLATFORMS,
  KINDS,
  PAGES,
  PAGE_KEYS,
  QUERY_SCOPES,
  SCOPES,
  SCOPE_KEYS,
  SERVED_SDK_MAJORS,
  SLOTS,
  TABLES,
  TABLE_KEYS,
  findPage,
  findScope,
  findTable,
  slotsForPage,
} from './manifest/constants';
export type {
  AdsChangeKind,
  AdsLevel,
  AdsSharedMetric,
  ChatDestinationMode,
  ContributionKind,
  CrashesOperation,
  DataQueryKind,
  ExtensionCategory,
  HostChart,
  HostEventName,
  HostPage,
  HostTable,
  KeywordDataOperation,
  KeywordDataPlatform,
  PageDefinition,
  ScopeDefinition,
  ScopeKey,
  SlotId,
  TableDefinition,
} from './manifest/constants';
export {
  defineManifest,
  exposeName,
  remoteName,
  uiContributions,
} from './manifest/define';
export { generationSchemaIssues } from './manifest/generation-schema';
export {
  connectorVendorAuth,
  manifestJsonSchema,
  manifestSchema,
  sdkMajors,
  validateManifest,
  workManifestWarnings,
} from './manifest/schema';
export {
  STANDARD_METRICS,
  STANDARD_METRIC_KEYS,
  isStandardMetricKey,
} from './manifest/standard-metrics';
export type { StandardMetricKey } from './manifest/standard-metrics';
export { toolOpenIssues } from './manifest/tool-open';
export type * from './manifest/types';
