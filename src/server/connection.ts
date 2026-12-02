/** The provider account an install is connected to on your server. */
export interface TappifyConnection {
  /**
   * Your own id for the connection, such as a GitHub installation id. Tappify
   * stores it on the install and sends it back on the calls that need it.
   */
  externalId: string;
  /** The account as its owner knows it, such as an organization's name. */
  name: string;
  /** One short sentence on what the connection reaches, shown under the name. */
  detail?: string;
  /** An https link where the owner manages the connection on the provider. */
  manageUrl?: string;
}

/**
 * What `POST /tappify/connection` answers, for an extension that declares
 * `server.connect`.
 *
 * @remarks
 * Answer from what your connect flow stored for the install in the token.
 * `null` means no account is connected: an install that is being created is
 * then not written, and an existing one asks its owner to connect again.
 */
export interface TappifyConnectionResult {
  connection: TappifyConnection | null;
}
