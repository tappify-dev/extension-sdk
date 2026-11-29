import { CARD_KEYS } from '../manifest/constants';
import type { MetricDeclaration, ToolDeclaration } from '../manifest/types';

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null
    ? (value as Record<string, unknown>)
    : null;
}

function list(value: unknown): unknown[] | null {
  return Array.isArray(value) ? value : null;
}

function isPoint(value: unknown): boolean {
  const pair = list(value);
  return (
    pair !== null &&
    pair.length === 2 &&
    typeof pair[0] === 'string' &&
    typeof pair[1] === 'number'
  );
}

/**
 * Checks a metrics response against the metrics the manifest declares and returns
 * what is wrong with it.
 *
 * @remarks
 * Returns an empty array when the response is sound, so a test asserts on an empty
 * list. It reports a body that is not `{ series: [...] }`, an entry with no
 * `metric` key, a metric the declarations do not name, a unit that disagrees with
 * the declared one, a `platform` other than `ios` or `android`, two series with
 * the same metric, dimensions and platform, a missing `points` array, and any
 * point that is not a `[string, number]` pair. It does not check that every declared metric is
 * answered, so assert on the length yourself when that matters. The strings are the
 * ones `tappify extension doctor` reports.
 *
 * @example
 * ```ts
 * import { validateMetricsResponse } from '@tappify/extension-sdk/testing';
 * import { expect, it } from 'vitest';
 *
 * const metrics = [
 *   { key: 'orders', label: 'Orders', unit: 'count' as const, kind: 'counter' as const },
 * ];
 *
 * it('answers orders as a counted series', () => {
 *   const response = { series: [{ metric: 'orders', unit: 'count', points: [['2026-09-01', 12]] }] };
 *   expect(validateMetricsResponse(response, metrics)).toEqual([]);
 * });
 * ```
 */
export function validateMetricsResponse(
  response: unknown,
  metrics: MetricDeclaration[],
): string[] {
  const series = list(record(response)?.series);

  if (series === null) {
    return [
      'A metrics response is { "series": [...] }. Return one entry per declared metric, even when it has no points.',
    ];
  }

  const issues: string[] = [];
  const declared = new Map(metrics.map(metric => [metric.key, metric]));
  const seen = new Map<string, number>();

  for (const [index, entry] of series.entries()) {
    const item = record(entry);
    const key = typeof item?.metric === 'string' ? item.metric : null;

    if (item === null || key === null) {
      issues.push(`series[${String(index)}] has no "metric" key.`);
      continue;
    }

    const metric = declared.get(key);
    if (metric === undefined) {
      issues.push(
        `series[${String(index)}] reports "${key}", which is not declared under contributes.connector.metrics.`,
      );
      continue;
    }

    if (item.unit !== metric.unit) {
      issues.push(
        `series[${String(index)}] reports unit "${String(item.unit)}" but "${key}" is declared as "${metric.unit}".`,
      );
    }

    if (
      item.platform !== undefined &&
      item.platform !== 'ios' &&
      item.platform !== 'android'
    ) {
      issues.push(
        `series[${String(index)}] has platform ${JSON.stringify(item.platform)}. Use "ios" or "android", or leave it out for both.`,
      );
    }

    const identity = JSON.stringify([
      key,
      Object.entries(record(item.dimensions) ?? {})
        .map(([dimension, value]) => `${dimension}=${String(value)}`)
        .sort(),
      item.platform ?? null,
    ]);
    const first = seen.get(identity);
    if (first === undefined) {
      seen.set(identity, index);
    } else {
      issues.push(
        `series[${String(index)}] repeats series[${String(first)}]: same metric, dimensions and platform. Merge them into one series.`,
      );
    }

    const points = list(item.points);
    if (points === null) {
      issues.push(`series[${String(index)}] has no "points" array.`);
      continue;
    }

    for (const [pointIndex, point] of points.entries()) {
      if (!isPoint(point)) {
        issues.push(
          `series[${String(index)}].points[${String(pointIndex)}] must be a two-element [timestamp, value] pair: a string and a number.`,
        );
      }
    }
  }

  return issues;
}

/**
 * Checks a tool's answer against the card shape its declared `returns` kind has to
 * carry, and returns what is missing.
 *
 * @remarks
 * Returns an empty array when the answer is sound. A `value` card needs `label` and
 * `value`, a `series` card `label` and `points`, a `table` card `columns` and
 * `rows`, a `list` card `items`, and a `comparison` card `label`, `left` and
 * `right`; anything that is not an object is reported on its own. It checks the
 * keys are present, not what they hold, so an empty `rows` array passes.
 * An optional `open` link is checked against the declared page ids when supplied.
 *
 * @example
 * ```ts
 * import { validateToolResponse } from '@tappify/extension-sdk/testing';
 * import { expect, it } from 'vitest';
 *
 * it('answers keyword_gaps with a table card', () => {
 *   const card = { columns: [{ key: 'term', label: 'Term' }], rows: [] };
 *   expect(validateToolResponse(card, 'table')).toEqual([]);
 * });
 * ```
 */
export function validateToolResponse(
  value: unknown,
  returns: ToolDeclaration['returns'],
  pages?: readonly string[],
): string[] {
  const body = record(value);
  if (body === null) {
    return [
      `A "${returns}" tool returns an object the host draws as a card, not ${typeof value}.`,
    ];
  }

  const issues = CARD_KEYS[returns]
    .filter(key => !(key in body))
    .map(
      key =>
        `A "${returns}" tool response needs a "${key}" key; the host draws the card from it.`,
    );

  if (body.open === undefined) return issues;
  const open = record(body.open);
  if (open === null || Array.isArray(open)) {
    issues.push('open is an object.');
    return issues;
  }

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

  const search = record(open.search);
  if (search === null || Array.isArray(search)) {
    issues.push('open.search is an object.');
    return issues;
  }
  const entries = Object.entries(search);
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
