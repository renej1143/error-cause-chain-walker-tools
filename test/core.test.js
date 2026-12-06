import test from 'node:test';
import assert from 'node:assert/strict';
import { walkErrorCauseChain, formatCauseChain } from '../src/index.js';

test('returns a single link for a plain error with no cause', () => {
  const err = new Error('boom');
  const links = walkErrorCauseChain(err);
  assert.equal(links.length, 1);
  assert.equal(links[0].depth, 0);
  assert.equal(links[0].name, 'Error');
  assert.equal(links[0].message, 'boom');
  assert.equal(links[0].cyclic, false);
  assert.equal(typeof links[0].stack, 'string');
});

test('follows nested causes in order', () => {
  const root = new Error('root');
  const middle = new Error('middle', { cause: root });
  const outer = new Error('outer', { cause: middle });

  const links = walkErrorCauseChain(outer);
  assert.deepEqual(
    links.map((l) => [l.depth, l.message]),
    [
      [0, 'outer'],
      [1, 'middle'],
      [2, 'root'],
    ],
  );
});

test('preserves custom error names', () => {
  class CustomError extends Error {
    constructor(message, options) {
      super(message, options);
      this.name = 'CustomError';
    }
  }

  const inner = new CustomError('inner');
  const outer = new Error('outer', { cause: inner });
  const links = walkErrorCauseChain(outer);
  assert.equal(links[0].name, 'Error');
  assert.equal(links[1].name, 'CustomError');
});

test('handles non-error causes such as strings and numbers', () => {
  const err = new Error('wrapped', { cause: 'a string cause' });
  const links = walkErrorCauseChain(err);
  assert.equal(links.length, 2);
  assert.equal(links[1].name, 'Error');
  assert.equal(links[1].message, '');
  assert.equal(links[1].stack, undefined);
});

test('handles a cause that is a plain object with a message', () => {
  const cause = { name: 'PlainObject', message: 'from a plain object' };
  const err = new Error('wrapped', { cause });
  const links = walkErrorCauseChain(err);
  assert.equal(links[1].name, 'PlainObject');
  assert.equal(links[1].message, 'from a plain object');
  assert.equal(links[1].stack, undefined);
});

test('marks repeated objects as cyclic and stops walking', () => {
  const a = new Error('a');
  const b = new Error('b', { cause: a });
  // Deliberately close the loop.
  a.cause = b;

  const links = walkErrorCauseChain(a);
  assert.equal(links.length, 3);
  assert.equal(links[2].cyclic, true);
  assert.equal(links[2].message, 'a');
});

test('accepts a non-object input as a single synthetic link', () => {
  const links = walkErrorCauseChain('just a string');
  assert.equal(links.length, 1);
  assert.equal(links[0].name, 'Error');
  assert.equal(links[0].message, '');
  assert.equal(links[0].stack, undefined);
});

test('accepts null and undefined without throwing', () => {
  assert.equal(walkErrorCauseChain(null).length, 1);
  assert.equal(walkErrorCauseChain(undefined).length, 1);
});

test('formatCauseChain renders the ordered chain', () => {
  const inner = new Error('inner');
  inner.stack = 'Error: inner\n    at inner';
  const outer = new Error('outer', { cause: inner });
  outer.stack = 'Error: outer\n    at outer';

  const text = formatCauseChain(outer);
  assert.equal(
    text,
    'Error: outer\n  Error: outer\n      at outer\nCaused by: Error: inner\n  Error: inner\n      at inner',
  );
});

test('formatCauseChain notes a detected cycle', () => {
  const a = new Error('a');
  const b = new Error('b', { cause: a });
  a.cause = b;

  const text = formatCauseChain(a);
  assert.match(text, /Caused by: Error: a \(cycle detected\)/);
});

test('formatCauseChain works without stack traces', () => {
  const inner = { name: 'Inner', message: 'inner message' };
  const outer = new Error('outer', { cause: inner });
  delete outer.stack;

  const text = formatCauseChain(outer);
  assert.equal(text, 'Error: outer\nCaused by: Inner: inner message');
});
