const express = require('express');
const router = express.Router();
const conversationController = require('../controllers/conversationController');
const { auth } = require('../middleware/authMiddleware');

router.get('/', auth, conversationController.getConversations);
router.get('/:userId', auth, conversationController.getConversation);
router.post('/:userId', auth, conversationController.sendConversationMessage);
router.put('/:userId/read', auth, conversationController.markConversationRead);
router.put('/:userId/archive', auth, conversationController.archiveConversation);
router.put('/:userId/unarchive', auth, conversationController.unarchiveConversation);
router.put('/actions/unarchive-all', auth, conversationController.unarchiveAll);

module.exports = router;
