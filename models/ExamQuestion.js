const mongoose = require('mongoose');

// Read-only view of test questions (see C3Website/server/models/ExamQuestion.js).
const examQuestionSchema = new mongoose.Schema({}, { strict: false, collection: 'ExamQuestions' });

module.exports = mongoose.models.ExamQuestion || mongoose.model('ExamQuestion', examQuestionSchema);
