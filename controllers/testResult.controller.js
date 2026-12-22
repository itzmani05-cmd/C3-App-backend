const mongoose = require('mongoose');
const User = require('../models/User');
const Test = require('../models/Test');
const StudentExam = require('../models/StudentExam');
const ExamQuestion = require('../models/ExamQuestion');
const { isResultVisible, toReviewQuestion, sortByPattern } = require('../utils/testResults');

// Attempts are keyed by email on the website. The id comes from the verified token, never from the request.
async function studentEmail(req) {
  const user = await User.findById(req.userId).select('email').lean();
  return user?.email || null;
}

// Rank exists only once released. Equal scores share a rank.
async function summarize(attempt, test) {
  let rank = null;
  let totalRanked = null;
  if (test.resultsReleasedAt) {
    const [total, ahead] = await Promise.all([
      StudentExam.countDocuments({ testId: test._id, submitted: true }),
      StudentExam.countDocuments({ testId: test._id, submitted: true, score: { $gt: attempt.score } }),
    ]);
    rank = ahead + 1;
    totalRanked = total;
  }
  const { score, maxScore, percentage, totalQuestions, correctCount, wrongCount, unansweredCount, submittedAt } = attempt;
  return {
    testId: test._id, testName: test.name, submittedAt, score, maxScore, percentage,
    totalQuestions, correctCount, wrongCount, unansweredCount, rank, totalRanked,
  };
}

exports.list = async (req, res) => {
  try {
    const email = await studentEmail(req);
    if (!email) return res.json({ results: [] });
    const attempts = await StudentExam.find({ studentEmail: email, submitted: true }).select('-answers').sort({ submittedAt: -1 }).lean();
    const tests = await Test.find({ _id: { $in: attempts.map((a) => a.testId).filter(Boolean) } }).lean();
    const testById = new Map(tests.map((t) => [String(t._id), t]));
    const visible = attempts.filter((a) => isResultVisible(testById.get(String(a.testId))));
    res.json({ results: await Promise.all(visible.map((a) => summarize(a, testById.get(String(a.testId))))) });
  } catch (err) {
    console.error('TEST RESULT LIST ERROR:', err);
    res.status(500).json({ message: 'Error fetching test results' });
  }
};

exports.detail = async (req, res) => {
  try {
    const { testId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(testId)) return res.status(400).json({ message: 'Invalid test id' });
    const email = await studentEmail(req);
    const [attempt, test] = await Promise.all([
      email ? StudentExam.findOne({ studentEmail: email, testId, submitted: true }).lean() : null,
      Test.findById(testId).lean(),
    ]);
    if (!attempt || !isResultVisible(test)) return res.status(404).json({ message: 'Result not available' });

    const questions = await ExamQuestion.find({ $or: [{ testId: test._id }, { testName: attempt.testName }] }).lean();
    res.json({
      ...(await summarize(attempt, test)),
      questions: sortByPattern(questions, test.pattern).map((q) => toReviewQuestion(q, attempt.answers?.[String(q._id)])),
    });
  } catch (err) {
    console.error('TEST RESULT DETAIL ERROR:', err);
    res.status(500).json({ message: 'Error fetching test result' });
  }
};
