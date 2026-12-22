const mongoose = require('mongoose');
const Announcement = require('../models/Announcement');
const Notification = require('../models/Notification');
const User = require('../models/User');
const { sendNotification } = require('./notification.service');
const { buildStudentFilter } = require('./dailyChallengeNotifier');

const CONCURRENCY = 20;

// Same audience rules as daily challenges: active students, narrowed to the exam for exam-targeted announcements.
function buildAudienceFilter(audience) {
  if (audience && audience.type === 'exam') {
    if (!audience.examId || !mongoose.Types.ObjectId.isValid(audience.examId)) return null;
    return buildStudentFilter({ examId: audience.examId });
  }
  // A missing or empty list must reach nobody, never everyone.
  if (audience && audience.type === 'students') {
    if (!audience.userIds?.length) return null;
    return { ...buildStudentFilter({}), _id: { $in: audience.userIds } };
  }
  return buildStudentFilter({});
}

async function countAudience(audience) {
  const filter = buildAudienceFilter(audience);
  if (!filter) return 0;
  return User.countDocuments(filter);
}

// Safe to call more than once: the per-(user, announcement) dedupeKey makes repeats a no-op.
async function notifyAnnouncementPublished(announcementId) {
  if (!mongoose.Types.ObjectId.isValid(announcementId)) return { error: 'invalid announcement id' };

  const announcement = await Announcement.findById(announcementId).lean();
  if (!announcement) return { error: 'announcement not found' };
  if (announcement.status !== 'published') return { error: `announcement is ${announcement.status}, not published` };

  const filter = buildAudienceFilter(announcement.audience);
  if (!filter) return { error: 'announcement has no valid audience' };

  const students = await User.find(filter).select('_id expoPushToken').lean();

  let created = 0;
  let duplicates = 0;
  for (let i = 0; i < students.length; i += CONCURRENCY) {
    const results = await Promise.all(
      students.slice(i, i + CONCURRENCY).map((s) =>
        sendNotification({
          userId: s._id,
          type: 'announcement',
          title: announcement.title,
          body: announcement.message,
          dedupeKey: `announcement:${announcement._id}`,
          data: { announcementId: announcement._id, ...(announcement.audience?.testId && { testId: announcement.audience.testId }) },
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

// Removes the in-app copies when an admin deactivates or deletes an announcement.
async function retractAnnouncement(announcementId) {
  if (!mongoose.Types.ObjectId.isValid(announcementId)) return { error: 'invalid announcement id' };
  const res = await Notification.deleteMany({ type: 'announcement', 'data.announcementId': new mongoose.Types.ObjectId(announcementId) });
  return { removed: res.deletedCount || 0 };
}

module.exports = { notifyAnnouncementPublished, retractAnnouncement, countAudience, buildAudienceFilter };
