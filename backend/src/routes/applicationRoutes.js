const express = require('express');
const { authenticate } = require('../middleware/auth');
const applicationController = require('../controllers/applicationController');

const router = express.Router();
// Express 4 ignores rejected promises; send async errors to the error handler.
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

router.use(authenticate);

router.get('/categories', wrap(applicationController.getActiveLeaveCategories));
router.get('/profile', wrap(applicationController.getMyProfile));
router.put('/profile/home', wrap(applicationController.updateMyHomeDetails));
router.get('/balances', wrap(applicationController.getMyBalances));
router.get('/dashboard', wrap(applicationController.getMyDashboard));
router.get('/my', wrap(applicationController.listMyApplications));

router.post('/', wrap(applicationController.createApplication));
router.post('/:id/submit', wrap(applicationController.submitDraftApplication));
router.put('/:id', wrap(applicationController.updateAndResubmitApplication));
router.post('/:id/cancel', wrap(applicationController.cancelApplication));
router.get('/:id', wrap(applicationController.getApplicationDetails));

module.exports = router;
