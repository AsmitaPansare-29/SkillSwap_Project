const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/authMiddleware');
const { sendRequest, listRequests, updateRequest } = require('../controllers/requestController');

router.post('/', authMiddleware, sendRequest);
router.get('/', authMiddleware, listRequests);
router.put('/:id', authMiddleware, updateRequest);

module.exports = router;
