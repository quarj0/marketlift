import { test } from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { zod4FormResolver } from '../src/lib/zod4-form-resolver.ts';

// Match the fields and constraints involved in the initial listing steps.
const schema = z.object({
  title: z.string().min(8),
  description: z.string().min(30, 'Add at least 30 characters'),
  state: z.string().min(1),
  city: z.string().min(1),
  district: z.string().min(2, 'Enter a neighborhood'),
});
const resolver = zod4FormResolver(schema);
const validFirstStage = {
  title: 'A working test listing',
  description: '',
  state: 'RJ',
  city: 'Rio de Janeiro',
  district: 'Centro',
};

test('Zod 4 issues are converted to field errors, not thrown promises', async () => {
  const result = await resolver({
    title: 'A working test listing',
    description: '',
    state: '',
    city: '',
    district: '',
  });
  assert.deepEqual(Object.keys(result.errors), ['description', 'state', 'city', 'district']);
  assert.equal(result.errors.description.message, 'Add at least 30 characters');
  assert.equal(result.errors.district.message, 'Enter a neighborhood');
});

test('first stage has no field errors when only next-stage description is missing', async () => {
  const result = await resolver(validFirstStage);
  assert.deepEqual(Object.keys(result.errors), ['description']);
  for (const field of ['title', 'state', 'city', 'district']) {
    assert.equal(result.errors[field], undefined);
  }
});

test('valid details yield values for review and publication', async () => {
  const valid = {
    ...validFirstStage,
    description: 'A complete description of this test listing, ready for review.',
  };
  const result = await resolver(valid);
  assert.deepEqual(result.errors, {});
  assert.deepEqual(result.values, valid);
});
