const { getDB } = require('../config/db');

class BaseDAO {
  constructor(table, primaryKey = 'id') {
    this.table = table;
    this.pk = primaryKey;
  }

  get db() {
    return getDB();
  }

  async findAll(criteria = {}, orderBy = null, limit = null, offset = null) {
    let sql = `SELECT * FROM ${this.table}`;
    const params = [];
    const conditions = this._buildWhere(criteria, params);
    if (conditions) sql += ` WHERE ${conditions}`;
    if (orderBy) sql += ` ORDER BY ${orderBy}`;
    if (limit) sql += ` LIMIT ? OFFSET ?`;
    if (limit) params.push(parseInt(limit), parseInt(offset) || 0);
    const [rows] = await this.db.query(sql, params);
    return rows;
  }

  async findById(id) {
    const [[row]] = await this.db.query(`SELECT * FROM ${this.table} WHERE ${this.pk} = ?`, [id]);
    return row || null;
  }

  async findOne(criteria) {
    const params = [];
    const conditions = this._buildWhere(criteria, params);
    const [[row]] = await this.db.query(`SELECT * FROM ${this.table} WHERE ${conditions} LIMIT 1`, params);
    return row || null;
  }

  async create(data) {
    const keys = Object.keys(data);
    const placeholders = keys.map(() => '?');
    const values = keys.map(k => data[k]);
    const [result] = await this.db.query(
      `INSERT INTO ${this.table} (${keys.join(',')}) VALUES (${placeholders.join(',')})`,
      values
    );
    return { insertId: result.insertId, ...data };
  }

  async update(id, data) {
    const keys = Object.keys(data);
    const sets = keys.map(k => `${k}=?`);
    const values = keys.map(k => data[k]);
    values.push(id);
    await this.db.query(`UPDATE ${this.table} SET ${sets.join(',')} WHERE ${this.pk}=?`, values);
    return this.findById(id);
  }

  async delete(id) {
    const [result] = await this.db.query(`DELETE FROM ${this.table} WHERE ${this.pk}=?`, [id]);
    return result.affectedRows > 0;
  }

  async deleteWhere(criteria) {
    const params = [];
    const conditions = this._buildWhere(criteria, params);
    const [result] = await this.db.query(`DELETE FROM ${this.table} WHERE ${conditions}`, params);
    return result.affectedRows;
  }

  async count(criteria = {}) {
    let sql = `SELECT COUNT(*) as total FROM ${this.table}`;
    const params = [];
    const conditions = this._buildWhere(criteria, params);
    if (conditions) sql += ` WHERE ${conditions}`;
    const [[row]] = await this.db.query(sql, params);
    return row.total;
  }

  async raw(sql, params = []) {
    const [rows] = await this.db.query(sql, params);
    return rows;
  }

  async rawOne(sql, params = []) {
    const [[row]] = await this.db.query(sql, params);
    return row || null;
  }

  _buildWhere(criteria, params) {
    const keys = Object.keys(criteria);
    if (!keys.length) return '';
    return keys.map(k => {
      const val = criteria[k];
      if (Array.isArray(val)) {
        params.push(...val);
        return `${k} IN (${val.map(() => '?').join(',')})`;
      }
      if (val !== null && val !== undefined) {
        params.push(val);
        return `${k}=?`;
      }
      return '';
    }).filter(Boolean).join(' AND ');
  }
}

module.exports = BaseDAO;
