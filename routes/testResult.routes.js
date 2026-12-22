const express = require('express');
const router = express.Router();

const auth = require('../middleware/auth.middleware');
const controller = require('../controllers/testResult.controller');

router.use(auth);

router.get('/', controller.list);
router.get('/:testId', controller.detail);

module.exports = router;
