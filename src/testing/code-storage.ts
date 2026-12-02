import {
  sendCodeStorageEvent,
  type CodeStorageEvent,
  type SendCodeStorageEventOptions,
} from '../server/code-storage-events';

/**
 * Captures the signed Request `sendCodeStorageEvent` would post, without network I/O.
 *
 * @remarks
 * Runs the same validation, serialization and signing as `sendCodeStorageEvent`,
 * so a test of your provider webhook route asserts on exactly what Tappify
 * receives. An event that fails the schema throws the same `TypeError`.
 */
export async function signedCodeStorageEventRequest(
  event: CodeStorageEvent,
  options: Omit<SendCodeStorageEventOptions, 'fetch'>,
): Promise<Request> {
  let request: Request | undefined;
  await sendCodeStorageEvent(event, {
    ...options,
    fetch: (input, init) => {
      request = new Request(input, init);
      return Promise.resolve(new Response(null, { status: 202 }));
    },
  });
  if (!request)
    throw new Error('The code storage event sender did not produce a request.');
  return request;
}
