const BaseDAO = require('./BaseDAO');
const PropertyViewDAO = require('./PropertyViewDAO');

class PropertyDAO extends BaseDAO {
  constructor() {
    super('properties');
  }

  async findAllWithOwner(filters = {}) {
    let sql = `
      SELECT p.*, u.name as owner_name, u.avatar_color as owner_avatar_color
      FROM properties p
      JOIN users u ON p.user_id = u.id
      WHERE 1=1`;
    const params = [];

    if (filters.status) { sql += ` AND p.status=?`; params.push(filters.status); }
    if (filters.type) { sql += ` AND p.type=?`; params.push(filters.type); }
    if (filters.city) { sql += ` AND LOWER(p.location) LIKE LOWER(?)`; params.push(`%${filters.city}%`); }
    if (filters.minPrice) { sql += ` AND p.price>=?`; params.push(parseFloat(filters.minPrice)); }
    if (filters.maxPrice) { sql += ` AND p.price<=?`; params.push(parseFloat(filters.maxPrice)); }
    if (filters.bedrooms) { sql += ` AND p.bedrooms>=?`; params.push(parseInt(filters.bedrooms)); }
    if (filters.keyword) {
      sql += ` AND (LOWER(p.title) LIKE LOWER(?) OR LOWER(p.location) LIKE LOWER(?))`;
      params.push(`%${filters.keyword}%`, `%${filters.keyword}%`);
    }
    if (filters.userId) { sql += ` AND p.user_id=?`; params.push(filters.userId); }

    const orderBy = filters.orderBy || 'p.created_at DESC';
    sql += ` ORDER BY ${orderBy}`;

    const limit = filters.limit || 50;
    const offset = filters.offset || 0;
    sql += ` LIMIT ? OFFSET ?`;
    params.push(parseInt(limit), parseInt(offset));

    const rows = await this.raw(sql, params);
    return rows.map(p => this._parseImages(p));
  }

  async findByIdWithOwner(id) {
    const row = await this.rawOne(
      `SELECT p.*, u.name as owner_name, u.avatar_color
       FROM properties p JOIN users u ON p.user_id = u.id WHERE p.id=?`,
      [id]
    );
    return row ? this._parseImages(row) : null;
  }

  async getMine(userId) {
    const rows = await this.raw(
      'SELECT * FROM properties WHERE user_id=? ORDER BY created_at DESC', [userId]
    );
    return rows.map(p => this._parseImages(p));
  }

  async getFavorites(userId) {
    const rows = await this.raw(
      `SELECT p.* FROM properties p
       JOIN favorites f ON p.id = f.property_id
       WHERE f.user_id=? ORDER BY f.created_at DESC`, [userId]
    );
    return rows.map(p => ({ ...this._parseImages(p), isFavorite: true }));
  }

  async incrementViews(id, userId) {
    if (userId) {
      const already = await PropertyViewDAO.hasViewed(userId, id);
      if (already) return;
      await PropertyViewDAO.addView(userId, id);
    }
    await this.raw('UPDATE properties SET views=views+1 WHERE id=?', [id]);
  }

  async getUserStats(userId) {
    return this.rawOne(
      `SELECT COUNT(*) as count, COALESCE(SUM(views),0) as views, COALESCE(SUM(contacts),0) as contacts
       FROM properties WHERE user_id=?`, [userId]
    );
  }

  _parseImages(p) {
    if (!p) return p;
    try { p.images = typeof p.images === 'string' ? JSON.parse(p.images) : (p.images || []); }
    catch { p.images = []; }
    return p;
  }

  async countWithFilters(filters = {}) {
    let sql = `SELECT COUNT(*) as total FROM properties p WHERE 1=1`;
    const params = [];

    if (filters.status) { sql += ` AND p.status=?`; params.push(filters.status); }
    if (filters.type) { sql += ` AND p.type=?`; params.push(filters.type); }
    if (filters.city) { sql += ` AND LOWER(p.location) LIKE LOWER(?)`; params.push(`%${filters.city}%`); }
    if (filters.minPrice) { sql += ` AND p.price>=?`; params.push(parseFloat(filters.minPrice)); }
    if (filters.maxPrice) { sql += ` AND p.price<=?`; params.push(parseFloat(filters.maxPrice)); }
    if (filters.bedrooms) { sql += ` AND p.bedrooms>=?`; params.push(parseInt(filters.bedrooms)); }
    if (filters.keyword) {
      sql += ` AND (LOWER(p.title) LIKE LOWER(?) OR LOWER(p.location) LIKE LOWER(?))`;
      params.push(`%${filters.keyword}%`, `%${filters.keyword}%`);
    }
    if (filters.userId) { sql += ` AND p.user_id=?`; params.push(filters.userId); }

    const row = await this.rawOne(sql, params);
    return row ? row.total : 0;
  }
}

module.exports = new PropertyDAO();
