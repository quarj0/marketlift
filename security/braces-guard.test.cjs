'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const braces = require('../vendor/braces');

test('normal matching and brace expansion remain functional', () => {
  assert.deepEqual(braces('file/{a,b}.txt'), ['file/(a|b).txt']);
  assert.deepEqual(braces('file/{a,b}.txt', { expand: true }), ['file/a.txt', 'file/b.txt']);
  assert.deepEqual(braces('{1..3}', { expand: true }), ['1', '2', '3']);
  assert.equal(braces.stringify('{a,b}'), '{a,b}');
});

test('rejects maliciously deep brace and parenthesis patterns', () => {
  for (const ch of ['{', '(']) {
    const close = ch === '{' ? '}' : ')';
    const nested = ch.repeat(120) + 'x' + close.repeat(120);
    assert.throws(() => braces(nested), /maximum nesting depth/);
    assert.throws(() => braces(nested, { expand: true }), /maximum nesting depth/);
  }
});

test('guards recursive walkers for direct AST arguments', () => {
  let ast = { type: 'text', value: 'x' };
  for (let i = 0; i < 120; i++) ast = { type: 'brace', nodes: [ast] };
  assert.throws(() => braces.compile(ast), /maximum nesting depth/);
  assert.throws(() => braces.stringify(ast), /maximum nesting depth/);
  assert.throws(() => braces.expand(ast), /maximum nesting depth/);
});

test('lockfile cannot reinstall registry braces 3.0.3', () => {
  const lock = fs.readFileSync(path.join(__dirname, '..', 'pnpm-lock.yaml'), 'utf8');
  assert.doesNotMatch(lock, /^  braces@3\.0\.3:$/m);
  assert.match(lock, /braces: link:vendor\/braces/);
  assert.match(lock, /braces: link:\.\/vendor\/braces/);
});
