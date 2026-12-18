const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/authMiddleware');
const { listConnections, getConnection } = require('../controllers/connectionController');

router.get('/', authMiddleware, listConnections);
router.get('/:id', authMiddleware, getConnection);

module.exports = router;
