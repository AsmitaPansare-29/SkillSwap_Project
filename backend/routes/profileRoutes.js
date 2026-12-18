const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/authMiddleware');
const { getMyProfile, getUserProfile, updateMyProfile } = require('../controllers/profileController');

router.get('/', authMiddleware, getMyProfile);
router.put('/', authMiddleware, updateMyProfile);
router.get('/:id', authMiddleware, getUserProfile);

module.exports = router;
