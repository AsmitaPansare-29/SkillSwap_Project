const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/authMiddleware');
const { createRating, listRatingsForUser } = require('../controllers/ratingController');

router.post('/', authMiddleware, createRating);
router.get('/user/:id', listRatingsForUser);

module.exports = router;
