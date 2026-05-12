const express = require('express');
const router = express.Router();
const userController = require('../controllers/userController');
const conversationController = require('../controllers/conversationController');
const { auth } = require('../middleware/authMiddleware');

router.get('/notifications', auth, userController.getNotifications);
router.put('/notifications/read-all', auth, userController.markAllRead);
router.put('/notifications/:id/read', auth, userController.markNotifRead);
router.get('/stats', auth, userController.getStats);
router.get('/agents', userController.getAgents);
router.get('/public-stats', userController.getPublicStats);
router.get('/messages', auth, userController.getConversations);
router.post('/messages', auth, userController.sendMessage);
router.put('/messages/read-all', auth, userController.markAllMessagesRead);
router.put('/messages/:id/read', auth, userController.markMessageRead);

/* Block */
router.get('/blocks', auth, conversationController.getBlockedUsers);
router.post('/:id/block', auth, conversationController.blockUser);
router.post('/:id/unblock', auth, conversationController.unblockUser);

/* Report */
router.post('/:id/report', auth, conversationController.reportUser);

module.exports = router;
