const express = require('express');
const { authenticate } = require('../middleware/auth');
const applicationController = require('../controllers/applicationController');

const router = express.Router();

router.use(authenticate);

router.get('/categories', applicationController.getActiveLeaveCategories);
router.get('/profile', applicationController.getMyProfile);
router.get('/balances', applicationController.getMyBalances);
router.get('/dashboard', applicationController.getMyDashboard);
router.get('/my', applicationController.listMyApplications);

router.post('/', applicationController.createApplication);
router.post('/:id/submit', applicationController.submitDraftApplication);
router.put('/:id', applicationController.updateAndResubmitApplication);
router.post('/:id/cancel', applicationController.cancelApplication);
router.get('/:id', applicationController.getApplicationDetails);

module.exports = router;
