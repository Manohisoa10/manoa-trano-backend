const { MessageDAO, NotificationDAO, UserDAO } = require('../models');

exports.getConversations = async (req, res) => {
  try {
    const [summaries, archived, unreadRows] = await Promise.all([
      MessageDAO.getConversationSummaries(req.user.id),
      MessageDAO.getArchivedUserIds(req.user.id),
      MessageDAO.getUnreadCounts(req.user.id)
    ]);
    const unreadMap = {};
    unreadRows.forEach(r => { unreadMap[String(r.sender_id)] = r.unread_count; });

    const convMap = {};
    for (const msg of summaries) {
      if (msg.deleted_by_sender && String(msg.sender_id) === String(req.user.id)) continue;
      if (msg.deleted_by_receiver && String(msg.receiver_id) === String(req.user.id)) continue;
      const otherId = String(msg.sender_id) === String(req.user.id) ? msg.receiver_id : msg.sender_id;
      const otherName = String(msg.sender_id) === String(req.user.id) ? msg.receiver_name : msg.sender_name;
      const otherColor = String(msg.sender_id) === String(req.user.id) ? msg.receiver_color : msg.sender_color;
      const otherRole = String(msg.sender_id) === String(req.user.id) ? msg.receiver_role : msg.sender_role;
      const key = String(otherId);
      if (!convMap[key]) {
        convMap[key] = {
          id: 'conv_' + key,
          agentId: Number(otherId),
          agentName: otherName || 'Utilisateur',
          agentColor: otherColor || '#00f5d4',
          agentTitle: otherRole || '',
          agentPhone: '',
          lastMessage: msg.content,
          lastTime: msg.created_at,
          unread: unreadMap[key] || 0,
          isArchived: archived.includes(key),
          messages: []
        };
      }
    }
    const conversations = Object.values(convMap);
    conversations.sort((a, b) => new Date(b.lastTime) - new Date(a.lastTime));
    res.json(conversations);
  } catch (err) {
    res.status(500).json({ error: 'Erreur serveur' });
  }
};

exports.getConversation = async (req, res) => {
  try {
    const otherId = req.params.userId;
    const rows = await MessageDAO.getConversationBetween(req.user.id, otherId);
    const messages = rows
      .filter(m => !(m.deleted_at && String(m.sender_id) === String(req.user.id)))
      .filter(m => !(m.deleted_by_sender && String(m.sender_id) === String(req.user.id)))
      .filter(m => !(m.deleted_by_receiver && String(m.receiver_id) === String(req.user.id)))
      .map(m => ({
        id: m.id,
        senderId: m.sender_id,
        senderName: m.sender_name,
        content: m.content,
        fileUrl: m.file_url || null,
        fileType: m.file_type || null,
        fileName: m.file_name || null,
        replyTo: m.reply_to || null,
        createdAt: m.created_at,
        isRead: !!m.is_read
      })).sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));

    const otherUser = await UserDAO.findById(otherId);
    res.json({
      id: 'conv_' + otherId,
      agentId: Number(otherId),
      agentName: otherUser ? otherUser.name : 'Utilisateur',
      agentColor: otherUser ? (otherUser.avatar_color || '#00f5d4') : '#00f5d4',
      agentTitle: otherUser ? otherUser.user_type : '',
      agentPhone: otherUser ? otherUser.phone : '',
      messages: messages,
      lastMessage: messages.length > 0 ? messages[messages.length - 1].content : '',
      lastTime: messages.length > 0 ? messages[messages.length - 1].createdAt : null,
      unread: 0
    });
  } catch (err) {
    res.status(500).json({ error: 'Erreur serveur' });
  }
};

exports.sendConversationMessage = async (req, res) => {
  try {
    const { content, fileUrl, fileType, fileName, replyTo } = req.body;
    const receiverId = req.params.userId;
    if (!receiverId || (!content && !fileUrl)) {
      return res.status(400).json({ error: 'Champs manquants' });
    }
    const blocked = await MessageDAO.isBlocked(req.user.id, receiverId);
    if (blocked) return res.status(403).json({ error: 'Vous ne pouvez pas envoyer de message à cet utilisateur' });
    const msgId = await MessageDAO.send(req.user.id, receiverId, content || '', fileUrl, fileType, fileName, replyTo);
    await NotificationDAO.createForUser(
      receiverId,
      `Nouveau message de ${req.user.name}`,
      'message'
    );
    const otherUser = await UserDAO.findById(receiverId);
    res.status(201).json({
      id: 'conv_' + receiverId,
      agentId: Number(receiverId),
      agentName: otherUser ? otherUser.name : 'Utilisateur',
      agentColor: otherUser ? (otherUser.avatar_color || '#00f5d4') : '#00f5d4',
      messages: [{
        id: msgId,
        senderId: req.user.id,
        senderName: req.user.name,
        content: content || '',
        fileUrl: fileUrl || null,
        fileType: fileType || null,
        fileName: fileName || null,
        replyTo: replyTo || null,
        createdAt: new Date().toISOString(),
        isRead: false
      }]
    });
  } catch (err) {
    res.status(500).json({ error: 'Erreur serveur' });
  }
};

exports.markConversationRead = async (req, res) => {
  try {
    const otherId = req.params.userId;
    await MessageDAO.markReadBetween(req.user.id, otherId);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: 'Erreur serveur' });
  }
};

exports.deleteMessage = async (req, res) => {
  try {
    const messageId = req.params.id;
    await MessageDAO.deleteForEveryone(messageId, req.user.id);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: 'Erreur serveur' });
  }
};

exports.deleteMessageSelf = async (req, res) => {
  try {
    const messageId = req.params.id;
    await MessageDAO.deleteForSelf(messageId, req.user.id);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: 'Erreur serveur' });
  }
};

exports.blockUser = async (req, res) => {
  try {
    const blockedId = req.params.id;
    if (String(blockedId) === String(req.user.id)) return res.status(400).json({ error: 'Impossible de se bloquer soi-même' });
    await MessageDAO.blockUser(req.user.id, blockedId);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: 'Erreur serveur' });
  }
};

exports.unblockUser = async (req, res) => {
  try {
    await MessageDAO.unblockUser(req.user.id, req.params.id);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: 'Erreur serveur' });
  }
};

exports.getBlockedUsers = async (req, res) => {
  try {
    const list = await MessageDAO.getBlockedUsers(req.user.id);
    res.json(list);
  } catch (err) {
    res.status(500).json({ error: 'Erreur serveur' });
  }
};

exports.reportUser = async (req, res) => {
  try {
    const { reason } = req.body || {};
    const reportedId = req.params.id;
    if (String(reportedId) === String(req.user.id)) return res.status(400).json({ error: 'Impossible de se signaler soi-même' });
    await MessageDAO.reportUser(req.user.id, reportedId, reason || 'Signalement utilisateur');
    res.json({ ok: true, message: 'Signalement envoyé' });
  } catch (err) {
    res.status(500).json({ error: 'Erreur serveur' });
  }
};

exports.archiveConversation = async (req, res) => {
  try {
    const otherId = req.params.userId;
    await MessageDAO.archiveConversation(req.user.id, otherId);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: 'Erreur serveur' });
  }
};

exports.unarchiveConversation = async (req, res) => {
  try {
    await MessageDAO.unarchiveConversation(req.user.id, req.params.userId);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: 'Erreur serveur' });
  }
};

exports.unarchiveAll = async (req, res) => {
  try {
    await MessageDAO.unarchiveAll(req.user.id);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: 'Erreur serveur' });
  }
};
