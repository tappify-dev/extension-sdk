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
