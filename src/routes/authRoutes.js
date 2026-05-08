const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const { auth } = require('../middleware/authMiddleware');
const { registerRules, loginRules, otpRules, validate } = require('../validators/auth');

router.post('/send-otp', otpRules, validate, authController.sendOtp);
router.post('/verify-otp', authController.verifyOtp);
router.post('/register', registerRules, validate, authController.register);
router.post('/login', loginRules, validate, authController.login);
router.get('/me', auth, authController.getMe);
router.put('/me', auth, authController.updateMe);
router.post('/me/avatar', auth, authController.updateAvatar);

module.exports = router;
