const express = require('express');
const { authenticate } = require('../middleware/auth');
const { requireRole } = require('../middleware/rbac');
const adminController = require('../controllers/adminController');

const router = express.Router();

router.use(authenticate, requireRole('administrator'));

router.get('/dashboard', adminController.getAdminDashboardStats);

// User Registration & Account Management
router.get('/users', adminController.listUsers);
router.post('/users', adminController.createUser);
router.put('/users/:id', adminController.updateUser);
router.patch('/users/:id/status', adminController.toggleUserStatus);
router.post('/users/:id/reset-password', adminController.resetUserPassword);
router.get('/officers', adminController.getApprovingOfficers);

// Leave Categories & Configurable Balances
router.get('/categories', adminController.listCategories);
router.post('/categories', adminController.createCategory);
router.put('/categories/:id', adminController.updateCategory);
router.get('/balances', adminController.listBalances);
router.post('/balances', adminController.upsertBalance);
router.post('/balances/bulk-allocate', adminController.bulkAllocateYear);

// Approval Workflows
router.get('/workflows', adminController.listWorkflows);
router.post('/workflows', adminController.createWorkflow);
router.put('/workflows/:id', adminController.updateWorkflow);

// Personnel & Audit Logs
router.get('/personnel', adminController.listPersonnel);
router.get('/audit-logs', adminController.listAuditLogs);

// SQL Editor
router.get('/sql/tables', adminController.listSqlTables);
router.post('/sql/query', adminController.runSql);

module.exports = router;
