const { normalizeQuestion } = require('./questionFormat');

// Same rule as the website: a test with a closing time hides results until the admin releases them.
const isResultVisible = (test) => !!test && !!test.publishToStudent && !(test.availableUntil && !test.resultsReleasedAt);

const letterIndex = (letter) => String(letter).trim().toLowerCase().charCodeAt(0) - 97;

// The student's stored answer ("b", "a,c" or "12.5") in the shape the app's review card reads.
function toAnswer(answerType, raw) {
  const value = String(raw ?? '').trim();
  if (answerType === 'numerical') return { selectedNumericalAnswer: value };
  if (answerType === 'multiple') return { selectedOptionIndexes: value ? value.split(',').map(letterIndex) : [] };
  return { selectedOptionIndex: value ? letterIndex(value) : null };
}

function toReviewQuestion(question, rawAnswer) {
  const { correct_answer, question: questionText, ...rest } = normalizeQuestion(question);
  const review = { ...rest, questionText };
  // The website accepts a numerical answer within 0.01 when the question has no range of its own.
  const exact = Number(correct_answer);
  if (review.answerType === 'numerical' && typeof review.answerMin !== 'number' && Number.isFinite(exact)) {
    review.answerMin = exact - 0.009999;
    review.answerMax = exact + 0.009999;
  }
  return { question: review, answer: toAnswer(review.answerType, rawAnswer) };
}

// Questions in the order of the test's parts and sections.
function sortByPattern(questions, pattern) {
  if (!Array.isArray(pattern) || pattern.length === 0) return questions;
  const order = pattern.flatMap((part) => (part.sections || []).map((section) => `${part.name}::${section.name}`));
  const rank = (q) => {
    const i = order.indexOf(`${q.part}::${q.section}`);
    return i === -1 ? order.length : i;
  };
  return [...questions].sort((a, b) => rank(a) - rank(b));
}

module.exports = { isResultVisible, toReviewQuestion, sortByPattern };
