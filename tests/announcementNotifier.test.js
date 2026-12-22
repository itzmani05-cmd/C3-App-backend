const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const mongoose = require('mongoose');

const id = () => new mongoose.Types.ObjectId();
const E1 = id();
const E2 = id();
const ann = { _id: id(), title: 'Holiday', message: 'No class Friday', status: 'published', audience: { type: 'all' } };

const users = [
  { _id: id(), role: 'student', examIds: [E1], expoPushToken: 'ExponentPushToken[a]' },
  { _id: id(), role: 'Student', examIds: [E2], expoPushToken: 'ExponentPushToken[b]' },
  { _id: id(), role: 'student', examIds: [E1], isActive: false, expoPushToken: 'ExponentPushToken[c]' },
  { _id: id(), role: 'student', examIds: [E1], status: 'blocked' },
  { _id: id(), role: 'student', examIds: [E1] }, // no push token
  { _id: id(), role: 'admin', examIds: [E1] },
];

function matches(u, f) {
  return Object.entries(f).every(([k, c]) => {
    const v = u[k];
    if (c && typeof c === 'object' && !Array.isArray(c) && !(c instanceof mongoose.Types.ObjectId)) {
      if ('$in' in c && !c.$in.includes(v)) return false;
      if ('$nin' in c && c.$nin.includes(v)) return false;
      if ('$ne' in c && v === c.$ne) return false;
      return true;
    }
    return Array.isArray(v) ? v.some((x) => String(x) === String(c)) : String(v) === String(c);
  });
}

// Fake notification store honouring the (userId, dedupeKey) unique index, like the real sendNotification.
const sent = [];
const stubs = {
  'models/Announcement': { findById: (i) => ({ lean: async () => (String(i) === String(ann._id) ? ann : null) }) },
  'models/Notification': { deleteMany: async () => ({ deletedCount: 0 }) },
  'models/User': {
    find: (f) => ({ select: () => ({ lean: async () => users.filter((u) => matches(u, f)) }) }),
    countDocuments: async (f) => users.filter((u) => matches(u, f)).length,
  },
  'services/notification.service': {
    sendNotification: async (p) => {
      const key = `${p.userId}|${p.dedupeKey}`;
      if (sent.some((s) => s.key === key)) return { created: false, duplicate: true };
      sent.push({ key, ...p });
      return { created: true };
    },
  },
};
const origLoad = Module._load;
Module._load = function (req, ...rest) {
  const hit = Object.keys(stubs).find((k) => req.endsWith(k) || req.endsWith('./' + k.split('/')[1]));
  return hit ? stubs[hit] : origLoad.call(this, req, ...rest);
};
const { notifyAnnouncementPublished, countAudience } = require('../services/announcementNotifier');
Module._load = origLoad;

test.beforeEach(() => {
  sent.length = 0;
  ann.status = 'published';
  ann.audience = { type: 'all' };
});

test('all active students are notified, including those without a push token', async () => {
  const r = await notifyAnnouncementPublished(ann._id);
  assert.deepEqual({ students: r.students, created: r.created }, { students: 3, created: 3 });
  const noToken = sent.find((s) => String(s.userId) === String(users[4]._id));
  assert.ok(noToken, 'in-app notification saved for student without token');
  assert.equal(noToken.pushToken, null);
  assert.ok(sent.every((s) => s.type === 'announcement' && s.title === 'Holiday' && s.body === 'No class Friday'));
});

test('inactive, blocked and non-student accounts are excluded', async () => {
  await notifyAnnouncementPublished(ann._id);
  const ids = sent.map((s) => String(s.userId));
  for (const u of [users[2], users[3], users[5]]) assert.ok(!ids.includes(String(u._id)));
});

test('exam audience reaches only that exam, not other exams', async () => {
  ann.audience = { type: 'exam', examId: E1 };
  const r = await notifyAnnouncementPublished(ann._id);
  assert.equal(r.created, 2);
  assert.ok(!sent.some((s) => String(s.userId) === String(users[1]._id)));

  sent.length = 0;
  ann.audience = { type: 'exam', examId: E2 };
  assert.equal((await notifyAnnouncementPublished(ann._id)).created, 1);
});

test('listed students audience reaches only those students', async () => {
  ann.audience = { type: 'students', userIds: [users[1]._id, users[2]._id] };
  const r = await notifyAnnouncementPublished(ann._id);
  assert.equal(r.created, 1); // users[2] is inactive
  assert.equal(String(sent[0].userId), String(users[1]._id));

  sent.length = 0;
  ann.audience = { type: 'students', userIds: [] };
  assert.ok((await notifyAnnouncementPublished(ann._id)).error);
  assert.equal(sent.length, 0);
});

test('sending twice creates no duplicates', async () => {
  await notifyAnnouncementPublished(ann._id);
  const again = await notifyAnnouncementPublished(ann._id);
  assert.equal(again.created, 0);
  assert.equal(again.duplicates, 3);
  assert.equal(sent.length, 3);
});

test('bad input is handled safely', async () => {
  assert.ok((await notifyAnnouncementPublished('nope')).error);
  assert.ok((await notifyAnnouncementPublished(id())).error);
  ann.status = 'inactive';
  assert.ok((await notifyAnnouncementPublished(ann._id)).error);
  ann.status = 'published';
  ann.audience = { type: 'exam' }; // missing examId must not fall back to "everyone"
  assert.ok((await notifyAnnouncementPublished(ann._id)).error);
  assert.equal(await countAudience({ type: 'exam' }), 0);
  assert.equal(sent.length, 0);
});

test('audience count matches who would be notified', async () => {
  assert.equal(await countAudience({ type: 'all' }), 3);
  assert.equal(await countAudience({ type: 'exam', examId: E1 }), 2);
});
