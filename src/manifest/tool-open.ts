const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Checks the `open` link of a tool response.
 *
 * @remarks
 * Returns an empty array when the link is sound. The host runs the same check
 * on every tool response, and drops a link that fails it. Pass the page ids the
 * manifest declares to also check that `open.page` is one of them.
 *
 * @example
 * ```ts
 * import { toolOpenIssues } from '@tappify/extension-sdk/manifest';
 *
 * toolOpenIssues({ page: 'decks', search: { template: 'seed' } }, ['decks']);
 * // []
 * ```
 */
export function toolOpenIssues(
  open: unknown,
  pages?: readonly string[],
): string[] {
  if (!isRecord(open)) return ['open is an object.'];

  const issues: string[] = [];
  if (typeof open.page !== 'string' || open.page.length === 0) {
    issues.push('open.page is a non-empty string.');
  } else if (pages && !pages.includes(open.page)) {
    issues.push(
      `open.page "${open.page}" is not a page this extension declares.`,
    );
  }
  if (
    open.path !== undefined &&
    (typeof open.path !== 'string' || !open.path.startsWith('/'))
  ) {
    issues.push('open.path starts with "/".');
  }
  if (open.search === undefined) return issues;

  if (!isRecord(open.search)) {
    issues.push('open.search is an object.');
    return issues;
  }
  const entries = Object.entries(open.search);
  if (entries.length > 10) issues.push('open.search has at most 10 keys.');
  for (const [key, entry] of entries) {
    if (typeof entry !== 'string') {
      issues.push(`open.search.${key} is a string.`);
    } else if (entry.length > 300) {
      issues.push(`open.search.${key} is longer than 300 characters.`);
    }
  }
  return issues;
}
