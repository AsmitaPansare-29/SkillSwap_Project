const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/authMiddleware');
const { findMatches, getMatchDetails } = require('../controllers/matchController');

router.get('/', authMiddleware, findMatches);
router.get('/:userId', authMiddleware, getMatchDetails);

module.exports = router;
