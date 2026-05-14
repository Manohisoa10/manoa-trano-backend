const BaseDAO = require('./BaseDAO');

class NotificationDAO extends BaseDAO {
  constructor() {
    super('notifications');
  }

  async getByUser(userId, limit = 20) {
    return this.raw(
      'SELECT * FROM notifications WHERE user_id=? ORDER BY created_at DESC LIMIT ?',
      [userId, limit]
    );
  }

  async createForUser(userId, message, type = 'info') {
    return this.create({ user_id: userId, message, type });
  }

  async markAllRead(userId) {
    await this.raw('UPDATE notifications SET is_read=1 WHERE user_id=?', [userId]);
  }

  async markRead(id, userId) {
    await this.raw('UPDATE notifications SET is_read=1 WHERE id=? AND user_id=?', [id, userId]);
  }

  async countUnread(userId) {
    const row = await this.rawOne(
      'SELECT COUNT(*) as count FROM notifications WHERE user_id=? AND is_read=0', [userId]
    );
    return row ? row.count : 0;
  }
}

module.exports = new NotificationDAO();
