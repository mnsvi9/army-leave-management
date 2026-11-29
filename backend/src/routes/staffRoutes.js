const express = require('express');
const { authenticate } = require('../middleware/auth');
const { requireRole } = require('../middleware/rbac');
const staffController = require('../controllers/staffController');

const router = express.Router();

router.use(authenticate, requireRole('admin_staff', 'administrator'));

router.get('/dashboard', staffController.getStaffDashboard);
router.get('/options', staffController.getStaffOptions);
router.get('/applications', staffController.searchApplications);
router.get('/personnel-history', staffController.getPersonnelLeaveHistory);
router.post('/applications/:id/start-verification', staffController.startVerification);
router.post('/applications/:id/forward', staffController.verifyAndForwardApplication);

module.exports = router;
