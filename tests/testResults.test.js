const test = require('node:test');
const assert = require('node:assert/strict');
const { isResultVisible, toReviewQuestion } = require('../utils/testResults');

test('results of a test with a closing time stay hidden until released', () => {
  const published = { publishToStudent: true };
  assert.equal(isResultVisible(published), true);
  assert.equal(isResultVisible({ ...published, availableUntil: new Date() }), false);
  assert.equal(isResultVisible({ ...published, availableUntil: new Date(), resultsReleasedAt: new Date() }), true);
  assert.equal(isResultVisible({ publishToStudent: false }), false);
  assert.equal(isResultVisible(null), false);
});

test('stored answers and correct answers map to option positions', () => {
  const options = { a: 'w', b: 'x', c: 'y', d: 'z' };
  const single = toReviewQuestion({ question: 'Q', answerType: 'single', options, correct_answer: 'a' }, 'c');
  assert.equal(single.question.correctAnswer, 0);
  assert.equal(single.answer.selectedOptionIndex, 2);
  assert.equal(single.question.questionText, 'Q');

  const multiple = toReviewQuestion({ question: 'Q', answerType: 'multiple', options, correct_answer: ['b', 'd'] }, 'b,d');
  assert.deepEqual(multiple.question.correctOptionIndexes, [1, 3]);
  assert.deepEqual(multiple.answer.selectedOptionIndexes, [1, 3]);

  assert.equal(toReviewQuestion({ question: 'Q', options, correct_answer: 'a' }, undefined).answer.selectedOptionIndex, null);
});
