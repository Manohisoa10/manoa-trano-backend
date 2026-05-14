const BaseDAO = require('./BaseDAO');

class FavoriteDAO extends BaseDAO {
  constructor() {
    super('favorites');
  }

  async toggle(userId, propertyId) {
    const existing = await this.findOne({ user_id: userId, property_id: propertyId });
    if (existing) {
      await this.delete(existing.id);
      return { isFavorite: false, message: 'Retiré des favoris' };
    }
    await this.create({ user_id: userId, property_id: propertyId });
    return { isFavorite: true, message: 'Ajouté aux favoris' };
  }

  async getUserFavIds(userId) {
    const rows = await this.raw('SELECT property_id FROM favorites WHERE user_id=?', [userId]);
    return rows.map(r => r.property_id);
  }

  async countByUser(userId) {
    const row = await this.rawOne('SELECT COUNT(*) as count FROM favorites WHERE user_id=?', [userId]);
    return row ? parseInt(row.count, 10) || 0 : 0;
  }
}

module.exports = new FavoriteDAO();
