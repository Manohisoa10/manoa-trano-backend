const BaseDAO = require('./BaseDAO');

class ReviewDAO extends BaseDAO {
  constructor() {
    super('reviews');
  }

  async getByProperty(propertyId) {
    const rows = await this.raw(
      `SELECT r.*, u.name as reviewer_name
       FROM reviews r JOIN users u ON r.user_id = u.id
       WHERE r.property_id=? ORDER BY r.created_at DESC`, [propertyId]
    );
    return rows;
  }

  async getAverage(propertyId) {
    const row = await this.rawOne(
      'SELECT COALESCE(ROUND(AVG(rating), 1), 0) as avg FROM reviews WHERE property_id=?',
      [propertyId]
    );
    return row ? Number(row.avg) : 0;
  }

  async upsert(propertyId, userId, rating, comment) {
    await this.raw(
      `INSERT INTO reviews (property_id, user_id, rating, comment)
       VALUES (?,?,?,?)
       ON DUPLICATE KEY UPDATE rating=?, comment=?`,
      [propertyId, userId, rating, comment || null, rating, comment || null]
    );
  }
}

module.exports = new ReviewDAO();
