const mongoose = require('mongoose');

// Same collection the admin website writes to (see C3Website/server/models/Announcement.js).
const announcementSchema = new mongoose.Schema(
  {
    title: String,
    message: String,
    audience: {
      type: { type: String, enum: ['all', 'exam', 'students'] },
      examId: mongoose.Schema.Types.ObjectId,
      userIds: { type: [mongoose.Schema.Types.ObjectId], default: undefined },
      testId: mongoose.Schema.Types.ObjectId,
    },
    status: { type: String, enum: ['published', 'inactive'] },
    notifyStatus: String,
    stats: { targeted: Number, created: Number, duplicates: Number },
    publishedAt: Date,
  },
  { collection: 'announcements' }
);

module.exports = mongoose.models.Announcement || mongoose.model('Announcement', announcementSchema);
