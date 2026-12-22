// The exams a request should be limited to: the one the app asks for when the student is enrolled in it, otherwise all
// the exams they are enrolled in. Empty only for an account with no exam assigned.
function scopeExamIds(enrolledIds = [], requestedId) {
  const requested = enrolledIds.find((id) => String(id) === String(requestedId || ''));
  return requested ? [requested] : [...enrolledIds];
}

module.exports = { scopeExamIds };
