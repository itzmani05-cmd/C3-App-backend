const express = require('express');
const crypto = require('crypto');
const { notifyChallengePublished } = require('../services/dailyChallengeNotifier');
const { notifyAnnouncementPublished, retractAnnouncement, countAudience } = require('../services/announcementNotifier');

const router = express.Router();

// Server-to-server only (the admin website calls this). Guarded by a shared secret, not a user token.
function requireInternalKey(req, res, next) {
  const expected = process.env.INTERNAL_API_KEY;
  if (!expected) return res.status(503).json({ message: 'Internal API is not configured' });

  const given = Buffer.from(String(req.get('x-internal-key') || ''));
  const want = Buffer.from(expected);
  if (given.length !== want.length || !crypto.timingSafeEqual(given, want)) {
    return res.status(401).json({ message: 'Unauthorized' });
  }
  next();
}

router.post('/daily-challenges/:id/notify', requireInternalKey, async (req, res) => {
  try {
    const result = await notifyChallengePublished(req.params.id);
    if (result.error) return res.status(400).json({ message: result.error });
    res.json(result);
  } catch (err) {
    console.error('[internal] notify error:', err.message);
    res.status(500).json({ message: 'Server error' });
  }
});

// 'notify-students' is the same send; the website uses it for listed students so older servers reject it.
router.post(['/announcements/:id/notify', '/announcements/:id/notify-students'], requireInternalKey, async (req, res) => {
  try {
    const result = await notifyAnnouncementPublished(req.params.id);
    if (result.error) return res.status(400).json({ message: result.error });
    res.json(result);
  } catch (err) {
    console.error('[internal] announcement notify error:', err.message);
    res.status(500).json({ message: 'Server error' });
  }
});

router.post('/announcements/:id/retract', requireInternalKey, async (req, res) => {
  try {
    const result = await retractAnnouncement(req.params.id);
    if (result.error) return res.status(400).json({ message: result.error });
    res.json(result);
  } catch (err) {
    console.error('[internal] announcement retract error:', err.message);
    res.status(500).json({ message: 'Server error' });
  }
});

// Recipient count for the admin preview.
router.get('/announcements/audience-count', requireInternalKey, async (req, res) => {
  try {
    const { examId } = req.query;
    const audience = examId ? { type: 'exam', examId: String(examId) } : { type: 'all' };
    if (examId && !require('mongoose').Types.ObjectId.isValid(String(examId))) return res.status(400).json({ message: 'Invalid exam id' });
    res.json({ count: await countAudience(audience) });
  } catch (err) {
    console.error('[internal] audience count error:', err.message);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;
