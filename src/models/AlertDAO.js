const BaseDAO = require('./BaseDAO');

class AlertDAO extends BaseDAO {
  constructor() {
    super('alerts');
  }

  async getByUser(userId) {
    return this.findAll({ user_id: userId });
  }

  async getActiveAlerts() {
    return this.findAll({ active: 1 });
  }
}

module.exports = new AlertDAO();
