import { describe, expect, it } from 'vitest';
import { toolOpenIssues } from '../../src/manifest';

describe('toolOpenIssues', () => {
  it('accepts a link to a declared page with a path and search', () => {
    expect(
      toolOpenIssues(
        { page: 'decks', path: '/new', search: { template: 'seed' } },
        ['decks'],
      ),
    ).toEqual([]);
  });

  it('refuses a page the extension does not declare', () => {
    expect(toolOpenIssues({ page: 'other' }, ['decks'])).toEqual([
      'open.page "other" is not a page this extension declares.',
    ]);
  });

  it('refuses a link that is not an object', () => {
    expect(toolOpenIssues('decks')).toEqual(['open is an object.']);
    expect(toolOpenIssues(['decks'])).toEqual(['open is an object.']);
  });

  it('refuses a relative path, too many search keys and long values', () => {
    const search = Object.fromEntries(
      Array.from({ length: 11 }, (_, index) => [`k${index}`, 'v']),
    );
    expect(toolOpenIssues({ page: 'decks', path: 'new', search })).toEqual([
      'open.path starts with "/".',
      'open.search has at most 10 keys.',
    ]);
    expect(
      toolOpenIssues({ page: 'decks', search: { note: 'x'.repeat(301) } }),
    ).toEqual(['open.search.note is longer than 300 characters.']);
  });
});
