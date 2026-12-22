const mongoose = require('mongoose');

// Read-only view of the tests the admin website manages (see C3Website/server/models/Test.js).
const testSchema = new mongoose.Schema(
  {
    name: String,
    publishToStudent: Boolean,
    pattern: { type: mongoose.Schema.Types.Mixed },
    availableUntil: Date,
    resultsReleasedAt: Date,
  },
  { collection: 'Tests' }
);

module.exports = mongoose.models.Test || mongoose.model('Test', testSchema);
