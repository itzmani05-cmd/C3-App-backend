const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');

// Stub models/services so the notifier loads without a DB.
const origLoad = Module._load;
Module._load = function (req, ...rest) {
  if (/models\/(DailyChallenge|User)$/.test(req)) return {};
  if (/notification\.service$/.test(req)) return { sendNotification: async () => ({}) };
  return origLoad.call(this, req, ...rest);
};
const { buildStudentFilter } = require('../services/dailyChallengeNotifier');
Module._load = origLoad;

// Minimal matcher for the operators used in the filter.
function matches(u, f) {
  return Object.entries(f).every(([k, c]) => {
    const v = u[k];
    if (c && typeof c === 'object' && !Array.isArray(c) && !(c instanceof Date)) {
      if ('$in' in c && !c.$in.includes(v)) return false;
      if ('$nin' in c && c.$nin.includes(v)) return false;
      if ('$ne' in c && v === c.$ne) return false;
      if ('$exists' in c && (v !== undefined) !== c.$exists) return false;
      return true;
    }
    return Array.isArray(v) ? v.includes(c) : v === c;
  });
}

const users = [
  { id: 'a', role: 'student', examIds: ['E1'], expoPushToken: 'tok' },
  { id: 'b', role: 'student', examIds: ['E2'], expoPushToken: 'tok' },
  { id: 'c', role: 'student', examIds: ['E1'], isActive: false, expoPushToken: 'tok' },
  { id: 'd', role: 'student', examIds: ['E1'], status: 'blocked', expoPushToken: 'tok' },
  { id: 'e', role: 'student', examIds: ['E1'] },
];
const ids = (f) => users.filter((u) => matches(u, f)).map((u) => u.id);

test('only active students enrolled in the challenge exam', () => {
  assert.deepEqual(ids(buildStudentFilter({ examId: 'E1' })), ['a', 'e']);
});
test('students of another exam are excluded', () => {
  assert.deepEqual(ids(buildStudentFilter({ examId: 'E2' })), ['b']);
});
test('no examId keeps previous behaviour (all active students)', () => {
  assert.deepEqual(ids(buildStudentFilter({})), ['a', 'b', 'e']);
  assert.deepEqual(ids(buildStudentFilter(null)), ['a', 'b', 'e']);
});
test('sweep adds push-token requirement on top (no token => skipped)', () => {
  const f = { ...buildStudentFilter({ examId: 'E1' }), expoPushToken: { $exists: true, $ne: null, $nin: ['', null] } };
  assert.deepEqual(ids(f), ['a']);
});
