import { describe, expect, it } from 'vitest';
import { generationSchemaIssues } from '../../src/manifest/generation-schema';

describe('generationSchemaIssues', () => {
  const schema = {
    type: 'object',
    additionalProperties: false,
    required: ['title'],
    properties: {
      title: { type: 'string', maxLength: 80 },
      bullets: { type: 'array', maxItems: 5, items: { type: 'string' } },
    },
  };

  it('accepts the documented subset', () => {
    expect(generationSchemaIssues(schema)).toEqual([]);
  });

  it.each([
    { type: 'array', items: { type: 'string' } },
    { type: 'string' },
    'nope',
  ])('refuses a root that is not an object schema', root => {
    expect(generationSchemaIssues(root)).toEqual([
      'A generation schema is an object at the root.',
    ]);
  });

  it.each(['oneOf', '$ref', 'format'])('refuses %s with its path', keyword => {
    expect(
      generationSchemaIssues({
        type: 'object',
        properties: { a: { [keyword]: keyword === '$ref' ? './a.json' : [] } },
      }),
    ).toEqual([
      `properties.a: "${keyword}" is not supported in a generation schema.`,
    ]);
  });

  it('checks schemas inside array items', () => {
    expect(
      generationSchemaIssues({
        type: 'object',
        properties: {
          bullets: { type: 'array', items: { type: 'null' } },
        },
      }),
    ).toEqual([
      'properties.bullets.items: "type" must be object, array, string, number, integer or boolean.',
    ]);
  });

  it('refuses additional properties other than false', () => {
    expect(
      generationSchemaIssues({ type: 'object', additionalProperties: true }),
    ).toEqual(['"additionalProperties" must be false.']);
  });
});
