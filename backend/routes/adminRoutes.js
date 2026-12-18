const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/authMiddleware');
const roleMiddleware = require('../middleware/roleMiddleware');
const ctrl = require('../controllers/adminController');

// All routes below require an authenticated admin, except filing a report
router.post('/reports', authMiddleware, ctrl.createReport);

router.use(authMiddleware, roleMiddleware('admin'));
router.get('/users', ctrl.listUsers);
router.put('/users/:id/ban', ctrl.banUser);
router.put('/users/:id/unban', ctrl.unbanUser);
router.get('/reports', ctrl.listReports);
router.put('/reports/:id', ctrl.updateReportStatus);
router.get('/stats', ctrl.getStats);

module.exports = router;
