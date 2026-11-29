const express = require('express');
const { authenticate } = require('../middleware/auth');
const { requireRole } = require('../middleware/rbac');
const officerController = require('../controllers/officerController');

const router = express.Router();

router.use(authenticate, requireRole('approving_officer'));

router.get('/dashboard', officerController.getOfficerDashboard);
router.get('/applications', officerController.listAssignedApplications);
router.post('/applications/:id/decision', officerController.decideApplication);
router.get('/decisions', officerController.getMyDecisionHistory);

module.exports = router;
