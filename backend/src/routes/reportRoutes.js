const express = require('express');
const { authenticate } = require('../middleware/auth');
const { requireRole } = require('../middleware/rbac');
const reportController = require('../controllers/reportController');

const router = express.Router();

router.use(authenticate, requireRole('admin_staff', 'approving_officer', 'administrator'));

router.get('/', reportController.getReports);

module.exports = router;
