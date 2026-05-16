const express = require('express');
const router = express.Router();
const userController = require('../controllers/userController');
const conversationController = require('../controllers/conversationController');
const { auth } = require('../middleware/authMiddleware');

router.get('/', auth, userController.getConversations);
router.post('/', auth, userController.sendMessage);
router.put('/read-all', auth, userController.markAllMessagesRead);
router.put('/:id/read', auth, userController.markMessageRead);
router.delete('/:id', auth, conversationController.deleteMessage);
router.delete('/:id/self', auth, conversationController.deleteMessageSelf);

module.exports = router;
