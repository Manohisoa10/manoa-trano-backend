const BaseDAO = require('./BaseDAO');

class PropertyViewDAO extends BaseDAO {
  constructor() {
    super('property_views');
  }

  async hasViewed(userId, propertyId) {
    const row = await this.findOne({ user_id: userId, property_id: propertyId });
    return !!row;
  }

  async addView(userId, propertyId) {
    await this.create({ user_id: userId, property_id: propertyId });
  }
}

module.exports = new PropertyViewDAO();
