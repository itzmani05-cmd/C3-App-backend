const test = require('node:test');
const assert = require('node:assert/strict');
const { scopeExamIds } = require('../utils/examScope');

test('keeps to the requested exam when the student is enrolled in it', () => {
  assert.deepEqual(scopeExamIds(['gate', 'ae'], 'ae'), ['ae']);
});

test('never shows an exam the student is not enrolled in', () => {
  assert.deepEqual(scopeExamIds(['ae'], 'gate'), ['ae']);
});

test('uses every enrolled exam when none is requested', () => {
  assert.deepEqual(scopeExamIds(['gate', 'ae']), ['gate', 'ae']);
  assert.deepEqual(scopeExamIds([]), []);
});
