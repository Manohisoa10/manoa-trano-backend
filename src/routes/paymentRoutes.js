const express = require('express');
const router = express.Router();
const paymentController = require('../controllers/paymentController');

router.post('/initiate', paymentController.initiate);
router.post('/status', paymentController.status);
router.post('/providers', paymentController.providers);
router.post('/confirm', paymentController.confirm);
router.get('/history', paymentController.history);

module.exports = router;
