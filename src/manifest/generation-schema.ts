const types = new Set([
  'object',
  'array',
  'string',
  'number',
  'integer',
  'boolean',
]);
const countKeywords = ['minLength', 'maxLength', 'minItems', 'maxItems'];
const numberKeywords = ['minimum', 'maximum'];
const keywords = new Set([
  'type',
  'properties',
  'required',
  'items',
  'enum',
  ...countKeywords,
  ...numberKeywords,
  'description',
  'additionalProperties',
]);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Reports schemas outside the JSON Schema subset for generation inputs and outputs. */
export function generationSchemaIssues(schema: unknown): string[] {
  if (!isRecord(schema) || schema.type !== 'object') {
    return ['A generation schema is an object at the root.'];
  }

  const issues: string[] = [];
  const ancestors = new Set<object>();

  function visit(node: unknown, path: string): void {
    const issue = (message: string) =>
      issues.push(path ? `${path}: ${message}` : message);
    if (!isRecord(node)) {
      issue('Expected a schema object.');
      return;
    }
    if (ancestors.has(node)) {
      issue('A generation schema cannot contain a cycle.');
      return;
    }
    const unsupported = Object.keys(node).filter(key => !keywords.has(key));
    if (unsupported.length) {
      for (const key of unsupported) {
        issue(`"${key}" is not supported in a generation schema.`);
      }
      return;
    }
    if (typeof node.type !== 'string' || !types.has(node.type)) {
      issue(
        '"type" must be object, array, string, number, integer or boolean.',
      );
    }

    ancestors.add(node);
    const childPath = path ? `${path}.` : '';
    for (const [key, value] of Object.entries(node)) {
      if (key === 'properties') {
        if (!isRecord(value)) {
          issue('"properties" must be an object.');
        } else {
          for (const [property, child] of Object.entries(value)) {
            visit(child, `${childPath}properties.${property}`);
          }
        }
      } else if (key === 'items') {
        visit(value, `${childPath}items`);
      } else if (
        key === 'required' &&
        (!Array.isArray(value) ||
          !value.every(entry => typeof entry === 'string') ||
          new Set(value).size !== value.length)
      ) {
        issue('"required" must be an array of unique strings.');
      } else if (
        key === 'enum' &&
        (!Array.isArray(value) || value.length === 0)
      ) {
        issue('"enum" must be a non-empty array.');
      } else if (key === 'description' && typeof value !== 'string') {
        issue('"description" must be a string.');
      } else if (key === 'additionalProperties' && value !== false) {
        issue('"additionalProperties" must be false.');
      } else if (
        countKeywords.includes(key) &&
        (typeof value !== 'number' || !Number.isInteger(value) || value < 0)
      ) {
        issue(`"${key}" must be a non-negative integer.`);
      } else if (
        numberKeywords.includes(key) &&
        (typeof value !== 'number' || !Number.isFinite(value))
      ) {
        issue(`"${key}" must be a finite number.`);
      }
    }
    ancestors.delete(node);
  }

  visit(schema, '');
  return issues;
}
