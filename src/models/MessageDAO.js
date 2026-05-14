const BaseDAO = require('./BaseDAO');

class MessageDAO extends BaseDAO {
  constructor() {
    super('messages');
  }

  async getConversations(userId) {
    const rows = await this.raw(
      `SELECT m.*,
        s.name as sender_name, s.avatar_color as sender_color, s.user_type as sender_role,
        r.name as receiver_name, r.avatar_color as receiver_color, r.user_type as receiver_role
       FROM messages m
       JOIN users s ON m.sender_id = s.id
       JOIN users r ON m.receiver_id = r.id
       WHERE m.sender_id=? OR m.receiver_id=?
       ORDER BY m.created_at DESC
       LIMIT 500`,
      [userId, userId]
    );
    return rows;
  }

  async getConversationSummaries(userId) {
    const rows = await this.raw(
      `SELECT 
        m.id, m.sender_id, m.receiver_id, m.content, m.is_read, m.created_at,
        m.file_url, m.file_type,
        s.name as sender_name, s.avatar_color as sender_color, s.user_type as sender_role,
        r.name as receiver_name, r.avatar_color as receiver_color, r.user_type as receiver_role
       FROM messages m
       JOIN users s ON m.sender_id = s.id
       JOIN users r ON m.receiver_id = r.id
       INNER JOIN (
         SELECT 
           LEAST(sender_id, receiver_id) as user1,
           GREATEST(sender_id, receiver_id) as user2,
           MAX(id) as max_id
         FROM messages
         WHERE sender_id=? OR receiver_id=?
         GROUP BY LEAST(sender_id, receiver_id), GREATEST(sender_id, receiver_id)
       ) latest ON m.id = latest.max_id
       ORDER BY m.created_at DESC`,
      [userId, userId]
    );
    return rows;
  }

  async getUnreadCounts(userId) {
    const rows = await this.raw(
      `SELECT sender_id, COUNT(*) as unread_count
       FROM messages
       WHERE receiver_id=? AND is_read=0
       GROUP BY sender_id`,
      [userId]
    );
    return rows;
  }

  async getConversationBetween(userId, otherUserId) {
    const rows = await this.raw(
      `SELECT m.*,
        s.name as sender_name, s.avatar_color as sender_color, s.user_type as sender_role,
        r.name as receiver_name, r.avatar_color as receiver_color, r.user_type as receiver_role
       FROM messages m
       JOIN users s ON m.sender_id = s.id
       JOIN users r ON m.receiver_id = r.id
       WHERE (m.sender_id=? AND m.receiver_id=?) OR (m.sender_id=? AND m.receiver_id=?)
       ORDER BY m.created_at ASC`,
      [userId, otherUserId, otherUserId, userId]
    );
    return rows;
  }

  async markReadBetween(readerId, senderId) {
    await this.raw(
      'UPDATE messages SET is_read=1 WHERE receiver_id=? AND sender_id=? AND is_read=0',
      [readerId, senderId]
    );
  }

  async send(userId, receiverId, content, fileUrl, fileType, fileName, replyTo) {
    const data = { sender_id: userId, receiver_id: receiverId, content };
    if (fileUrl) data.file_url = fileUrl;
    if (fileType) data.file_type = fileType;
    if (fileName) data.file_name = fileName;
    if (replyTo) data.reply_to = replyTo;
    const result = await this.create(data);
    return result.insertId;
  }

  async markRead(messageId, userId) {
    await this.raw(
      'UPDATE messages SET is_read=1 WHERE id=? AND receiver_id=?',
      [messageId, userId]
    );
  }

  async markAllRead(userId) {
    await this.raw(
      'UPDATE messages SET is_read=1 WHERE receiver_id=? AND is_read=0',
      [userId]
    );
  }

  async countUnread(userId) {
    const row = await this.rawOne(
      'SELECT COUNT(*) as count FROM messages WHERE receiver_id=? AND is_read=0', [userId]
    );
    return row ? row.count : 0;
  }

  async deleteForEveryone(messageId, userId) {
    await this.raw(
      'UPDATE messages SET deleted_at=NOW() WHERE id=? AND sender_id=?',
      [messageId, userId]
    );
  }

  async deleteForSelf(messageId, userId) {
    await this.raw(
      `UPDATE messages SET
        deleted_by_sender = IF(sender_id=?, 1, deleted_by_sender),
        deleted_by_receiver = IF(receiver_id=?, 1, deleted_by_receiver)
      WHERE id=? AND (sender_id=? OR receiver_id=?)`,
      [userId, userId, messageId, userId, userId]
    );
  }

  async getBlockedUsers(userId) {
    return this.raw(
      'SELECT u.id, u.name, u.email, u.avatar_color, ub.created_at as blocked_at FROM user_blocks ub JOIN users u ON ub.blocked_user_id=u.id WHERE ub.user_id=? ORDER BY ub.created_at DESC',
      [userId]
    );
  }

  async blockUser(userId, blockedUserId) {
    try {
      await this.raw(
        'INSERT IGNORE INTO user_blocks (user_id, blocked_user_id) VALUES (?,?)',
        [userId, blockedUserId]
      );
      return true;
    } catch (e) { return false; }
  }

  async unblockUser(userId, blockedUserId) {
    await this.raw(
      'DELETE FROM user_blocks WHERE user_id=? AND blocked_user_id=?',
      [userId, blockedUserId]
    );
  }

  async isBlocked(userId, otherUserId) {
    const row = await this.rawOne(
      'SELECT id FROM user_blocks WHERE (user_id=? AND blocked_user_id=?) OR (user_id=? AND blocked_user_id=?) LIMIT 1',
      [userId, otherUserId, otherUserId, userId]
    );
    return !!row;
  }

  async reportUser(reporterId, reportedId, reason) {
    const result = await this.raw(
      'INSERT INTO user_reports (reporter_id, reported_id, reason) VALUES (?,?,?)',
      [reporterId, reportedId, reason || null]
    );
    return result.insertId;
  }

  async archiveConversation(userId, otherUserId) {
    await this.raw(
      'INSERT IGNORE INTO archived_conversations (user_id, other_user_id) VALUES (?,?)',
      [userId, otherUserId]
    );
  }

  async unarchiveConversation(userId, otherUserId) {
    await this.raw(
      'DELETE FROM archived_conversations WHERE user_id=? AND other_user_id=?',
      [userId, otherUserId]
    );
  }

  async getArchivedUserIds(userId) {
    const rows = await this.raw(
      'SELECT other_user_id FROM archived_conversations WHERE user_id=?',
      [userId]
    );
    return rows.map(r => String(r.other_user_id));
  }

  async unarchiveAll(userId) {
    await this.raw('DELETE FROM archived_conversations WHERE user_id=?', [userId]);
  }
}

module.exports = new MessageDAO();
