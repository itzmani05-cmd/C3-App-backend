const mongoose = require('mongoose');

// Read-only view of test attempts, which are taken and graded on the website (C3Website/server/models/StudentExam.js).
const studentExamSchema = new mongoose.Schema(
  {
    studentEmail: String,
    testId: mongoose.Schema.Types.ObjectId,
    testName: String,
    answers: { type: Map, of: String },
    submitted: Boolean,
    submittedAt: Date,
    score: Number,
    maxScore: Number,
    totalQuestions: Number,
    correctCount: Number,
    wrongCount: Number,
    unansweredCount: Number,
    percentage: Number,
  },
  { collection: 'studentexams' }
);

module.exports = mongoose.models.StudentExam || mongoose.model('StudentExam', studentExamSchema);
