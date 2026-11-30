import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { findAccessibilityViolations } from '../../src/testing';
import environment from '../../src/testing/vitest-environment';

describe('findAccessibilityViolations', () => {
  it('answers with nothing for labelled controls', async () => {
    const { container } = render(
      <form>
        <label htmlFor="name">Name</label>
        <input id="name" />
        <button type="submit">Save</button>
      </form>,
    );

    expect(await findAccessibilityViolations(container)).toEqual([]);
  });

  it('names the rule and the element for a button with no name and an input with no label', async () => {
    const { container } = render(
      <form>
        <input id="unlabelled" />
        <button type="submit" id="empty" />
      </form>,
    );

    const violations = await findAccessibilityViolations(container);

    expect(violations.map(violation => violation.rule).sort()).toEqual([
      'button-name',
      'label',
    ]);
    expect(
      violations.find(violation => violation.rule === 'button-name'),
    ).toMatchObject({ elements: ['#empty'] });
  });
});

describe('the SDK Vitest environment', () => {
  it('gives a scope a document and takes it away again', async () => {
    const scope: Record<string | symbol, unknown> = {};
    const { teardown } = environment.setup(scope);

    expect(scope.document).toBeDefined();
    expect(scope.window).toBeDefined();

    await teardown(scope);
    expect('document' in scope).toBe(false);
  });

  it('runs tests as browser code', () => {
    expect(environment.transformMode).toBe('web');
  });
});
