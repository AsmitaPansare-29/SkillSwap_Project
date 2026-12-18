const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/authMiddleware');
const roleMiddleware = require('../middleware/roleMiddleware');
const ctrl = require('../controllers/skillController');

router.get('/', ctrl.listSkills);
router.post('/', authMiddleware, roleMiddleware('admin'), ctrl.createSkill);

router.post('/teaching', authMiddleware, ctrl.addTeachingSkill);
router.delete('/teaching/:skillId', authMiddleware, ctrl.removeTeachingSkill);

router.post('/learning', authMiddleware, ctrl.addLearningSkill);
router.delete('/learning/:skillId', authMiddleware, ctrl.removeLearningSkill);

router.post('/availability', authMiddleware, ctrl.addAvailability);
router.delete('/availability/:id', authMiddleware, ctrl.removeAvailability);

module.exports = router;
