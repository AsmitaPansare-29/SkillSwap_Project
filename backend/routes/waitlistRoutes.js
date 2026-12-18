const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/authMiddleware');
const { joinWaitlist, myWaitlist, leaveWaitlist } = require('../controllers/waitlistController');

router.post('/', authMiddleware, joinWaitlist);
router.get('/', authMiddleware, myWaitlist);
router.delete('/:id', authMiddleware, leaveWaitlist);

module.exports = router;
