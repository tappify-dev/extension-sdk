import type { TapCredentialValues } from '../../src/client/types';
import type { HostEventName } from '../../src/manifest/constants';
import type { AdsOperationMap } from '../../src/server/ads';
import type { ChatOperationMap } from '../../src/server/chat';
import type { CodeStorageOperationMap } from '../../src/server/code-storage';
import type { TappifyConnectionResult } from '../../src/server/connection';
import type { CrashesOperationMap } from '../../src/server/crashes';
import type { WebhookEnvelope } from '../../src/server/events';
import type {
  FieldOptionsInput,
  FieldOptionsResult,
} from '../../src/server/fields';
import type {
  KeywordMetricsInput,
  KeywordMetricsResult,
  KeywordSuggestionsInput,
  KeywordSuggestionsResult,
} from '../../src/server/keywords';
import type {
  ContextBlock,
  MentionItems,
  MetricsInput,
  MetricsResponse,
  TappifyCallContext,
  TappifyClaims,
  TappifyDocuments,
  TappifyHealth,
  TappifyInstall,
  ToolOpenLink,
} from '../../src/server/types';
import type { WorkServerOperationMap } from '../../src/server/work';

/** The JSON body of every call Tappify posts to an extension server. */
export interface CallBody {
  /** The install the call was made for. The token's claims carry the same ids. */
  install: TappifyInstall;
  /** The project and the filter bar the call was made from. */
  context: TappifyCallContext;
  /** What the route was asked for. Its shape depends on the route. */
  input?: unknown;
  /** The values the owner entered for the credential fields the manifest declares. */
  credentials?: TapCredentialValues;
  /** The install's storage documents, keyed by collection name. */
  documents?: TappifyDocuments;
}

/** The body of `POST /tappify/events`. */
export interface EventCallBody extends Omit<CallBody, 'input'> {
  event: {
    /** The Tappify event the manifest subscribes to. */
    name: HostEventName;
    /** The event's payload, as the events reference lists it. */
    payload: Record<string, unknown>;
  };
}

/** The body of every answer that is not a success. */
export interface ErrorBody {
  error: {
    /** A stable code. The `TAP_` codes are the protocol's own; any other is yours. */
    code: string;
    /** A sentence the owner or the vendor can act on. */
    message: string;
    /** How long Tappify should wait before it asks again, with a 429 or a 503. */
    retryAfterSeconds?: number;
  };
}

/** A tool's answer: any JSON object, with an optional link to one of the extension's pages. */
export interface ToolAnswer {
  open?: ToolOpenLink;
  [key: string]: unknown;
}

/** One document as Tappify's storage routes answer it. */
export interface StorageDocument {
  id: string;
  data: Record<string, unknown>;
}

/** One page of a storage collection. */
export interface StoragePage {
  items: StorageDocument[];
  /** Present when there is a next page; pass it back as `cursor`. */
  cursor?: string;
}

interface Operation<Input, Output> {
  input: Input;
  output: Output;
}

/** Every route with a fixed operation name, keyed by its path segment. */
export interface Families {
  work: WorkServerOperationMap;
  ads: AdsOperationMap;
  keywords: {
    metrics: Operation<KeywordMetricsInput, KeywordMetricsResult>;
    suggestions: Operation<KeywordSuggestionsInput, KeywordSuggestionsResult>;
  };
  crashes: CrashesOperationMap;
  'code-storage': CodeStorageOperationMap;
  chat: ChatOperationMap;
}

export interface Protocol {
  callBody: CallBody;
  eventCallBody: EventCallBody;
  errorBody: ErrorBody;
  claims: TappifyClaims;
  health: TappifyHealth;
  metrics: Operation<MetricsInput, MetricsResponse>;
  connection: TappifyConnectionResult;
  fieldOptions: Operation<FieldOptionsInput, FieldOptionsResult>;
  toolAnswer: ToolAnswer;
  mentionItems: MentionItems;
  contextBlock: ContextBlock;
  webhookEnvelope: WebhookEnvelope;
  storagePage: StoragePage;
  storageDocument: StorageDocument;
  families: Families;
}
