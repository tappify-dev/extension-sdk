/** One accessibility rule that rendered markup breaks. */
export interface AccessibilityViolation {
  /** The rule's id, such as `button-name` or `label`. */
  rule: string;
  /** What the rule asks for, as a sentence. */
  help: string;
  /** A CSS selector for each element that breaks the rule. */
  elements: string[];
}

const RULE_GROUPS = [
  'cat.color',
  'cat.forms',
  'cat.name-role-value',
  'cat.keyboard',
];

/**
 * Checks rendered markup for the accessibility rules Tappify reviews an
 * extension against: contrast, form labels, names and roles, and keyboard use.
 *
 * @remarks
 * It answers with one entry per broken rule and an empty list when there is
 * none. `tappify extension doctor` runs the same check over every UI
 * contribution, so a test that passes here passes there. It needs a DOM, which a
 * Vitest run gets from `environment: 'happy-dom'` or from
 * `@tappify/extension-sdk/testing/vitest-environment`.
 *
 * @example
 * ```tsx
 * import { Button } from '@tappify/extension-sdk/ui';
 * import {
 *   findAccessibilityViolations,
 *   renderWithTap,
 * } from '@tappify/extension-sdk/testing';
 * import { expect, it } from 'vitest';
 *
 * it('has no accessibility violations', async () => {
 *   const { container } = renderWithTap(<Button>Save</Button>);
 *   expect(await findAccessibilityViolations(container)).toEqual([]);
 * });
 * ```
 */
export async function findAccessibilityViolations(
  container: Element,
): Promise<AccessibilityViolation[]> {
  const { default: axe } = await import('axe-core');
  const results = await axe.run(container, {
    runOnly: { type: 'tag', values: RULE_GROUPS },
  });
  return results.violations.map(violation => ({
    rule: violation.id,
    help: violation.help,
    elements: violation.nodes.map(node => node.target.join(' ')),
  }));
}
