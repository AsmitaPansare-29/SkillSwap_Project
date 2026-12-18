const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/authMiddleware');
const { createSession, listSessions, updateSession } = require('../controllers/sessionController');

router.post('/', authMiddleware, createSession);
router.get('/', authMiddleware, listSessions);
router.put('/:id', authMiddleware, updateSession);

module.exports = router;
