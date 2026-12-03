import { TapServerError } from '../client/errors';

/** Which field Tappify needs the choices of. */
export interface FieldOptionsInput {
  /** The `name` of a field declared with `source: "server"`. */
  field: string;
  /** What the owner answered for the fields this one depends on, by field name. */
  values: Record<string, string>;
  /** What the owner typed in the search box, or `''`. */
  query: string;
}

/** One choice the owner can pick. */
export interface FieldOption {
  /** What is stored and reaches your server as the field's value in `credentials`. */
  value: string;
  /** What the owner reads in the list. */
  label: string;
  /** A short second line under the label, such as a platform or a region. */
  detail?: string;
}

/**
 * What `POST /tappify/fields/options` answers, for a field declared with
 * `source: "server"`.
 *
 * @remarks
 * The call carries the install's `credentials`, so list the choices with the
 * owner's sign-in or key. Filter by `query` yourself when your list is too long
 * to send whole; at most 100 options are shown.
 */
export interface FieldOptionsResult {
  options: FieldOption[];
  /** The `value` Tappify selects until the owner picks another. */
  suggested?: string;
  /** One sentence shown in place of the list when there is nothing to choose. */
  emptyMessage?: string;
}

/** The code prefix of an answer that tells Tappify a stored field value no longer works. */
export const FIELD_REJECTED = 'TAP_FIELD_REJECTED';

/**
 * The error to throw when a field's stored value stopped working, such as a
 * project that was deleted at the provider.
 *
 * @remarks
 * Tappify stops calling the install, shows `message` to the owner and asks them
 * to answer the field again. Use it only for a `source: "server"` field.
 *
 * @example
 * ```ts
 * import { fieldRejected } from '@tappify/extension-sdk/server';
 *
 * function assertProject(found: boolean, slug: string) {
 *   if (found) return;
 *   throw fieldRejected(
 *     'project',
 *     `The project ${slug} is no longer available. Choose another project.`,
 *   );
 * }
 * ```
 */
export function fieldRejected(field: string, message: string): TapServerError {
  return new TapServerError(`${FIELD_REJECTED}:${field}`, message, 422);
}
