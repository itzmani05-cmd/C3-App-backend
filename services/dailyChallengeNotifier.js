const mongoose = require('mongoose');
const DailyChallenge = require('../models/DailyChallenge');
const User = require('../models/User');
const { sendNotification } = require('./notification.service');
const { questionCountLabel } = require('../utils/dailyChallengeHelpers');

const CONCURRENCY = 20;

// Active students who should hear about this challenge: enrolled in its exam when it has one.
// Shared with the fallback reminder sweep so both paths target exactly the same audience.
function buildStudentFilter(challenge) {
  const filter = {
    role: { $in: ['student', 'Student'] },
    isActive: { $ne: false },
    status: { $nin: ['inactive', 'blocked'] },
  };
  if (challenge && challenge.examId) filter.examIds = challenge.examId;
  return filter;
}

// Sends the "new Daily Challenge" notification to every active student enrolled in the challenge's exam.
// Safe to call more than once: notifications are unique per (user, challenge, type), so repeats are skipped.
async function notifyChallengePublished(challengeId) {
  if (!mongoose.Types.ObjectId.isValid(challengeId)) return { error: 'invalid challenge id' };

  const challenge = await DailyChallenge.findById(challengeId).lean();
  if (!challenge) return { error: 'challenge not found' };
  if (challenge.status !== 'published') return { error: `challenge is ${challenge.status}, not published` };

  const filter = buildStudentFilter(challenge);

  const students = await User.find(filter).select('_id expoPushToken').lean();
  const maxAttempts = challenge.maxAttempts > 0 ? challenge.maxAttempts : 3;

  let created = 0;
  let duplicates = 0;
  for (let i = 0; i < students.length; i += CONCURRENCY) {
    const batch = students.slice(i, i + CONCURRENCY);
    const results = await Promise.all(
      batch.map((s) =>
        sendNotification({
          userId: s._id,
          type: 'daily_challenge_published',
          title: '🔔 New C3 Daily Challenge',
          body: `Today's Daily Challenge is now available. ${questionCountLabel(challenge)}, ${maxAttempts} attempts.`,
          dailyChallengeId: challenge._id,
          data: { dailyChallengeId: challenge._id },
          pushToken: s.expoPushToken || null,
        })
      )
    );
    results.forEach((r) => {
      if (r.created) created += 1;
      else if (r.duplicate) duplicates += 1;
    });
  }

  return { students: students.length, created, duplicates };
}

module.exports = { notifyChallengePublished, buildStudentFilter };
