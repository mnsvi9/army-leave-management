const express = require('express');
const { getLoginStats } = require('../controllers/publicController');

const router = express.Router();

router.get('/login-stats', getLoginStats);

module.exports = router;
