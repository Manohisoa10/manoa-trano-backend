const BaseDAO = require('./BaseDAO');
const bcrypt = require('bcryptjs');

class UserDAO extends BaseDAO {
  constructor() {
    super('users');
  }

  async findByEmail(email) {
    return this.findOne({ email });
  }

  async emailExists(email) {
    const existing = await this.raw('SELECT id FROM users WHERE email = ?', [email]);
    return existing.length > 0;
  }

  async createUser({ name, email, password, phone, userType, languages, tags }) {
    const hash = await bcrypt.hash(password, 10);
    const colors = ['#3498db', '#2ecc71', '#9b59b6', '#e74c3c', '#f39c12'];
    const color = colors[Math.floor(Math.random() * colors.length)];
    const result = await this.create({
      name,
      email,
      phone: phone || null,
      password_hash: hash,
      user_type: userType || 'buyer',
      avatar_color: color,
      languages: JSON.stringify(languages || []),
      tags: JSON.stringify(tags || []),
    });
    return this.findById(result.insertId);
  }

  async verifyPassword(password, hash) {
    return bcrypt.compare(password, hash);
  }

  async updateProfile(id, { name, phone, avatar_url, role, languages, tags }) {
    const data = {};
    if (name !== undefined) data.name = name;
    if (phone !== undefined) data.phone = phone;
    if (avatar_url !== undefined) data.avatar_url = avatar_url;
    if (role !== undefined) data.user_type = role;
    if (languages !== undefined) data.languages = JSON.stringify(languages);
    if (tags !== undefined) data.tags = JSON.stringify(tags);
    return this.update(id, data);
  }

  toSafeUser(user) {
    if (!user) return null;
    const { password_hash, ...safe } = user;
    return {
      ...safe,
      permissions: this._getPermissions(user.user_type)
    };
  }

  formatUser(user) {
    if (!user) return null;
    let languages = [];
    if (user.languages) {
      try { languages = typeof user.languages === 'string' ? JSON.parse(user.languages) : user.languages; } catch(e) {}
    }
    let tags = [];
    if (user.tags) {
      try { tags = typeof user.tags === 'string' ? JSON.parse(user.tags) : user.tags; } catch(e) {}
    }
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.user_type,
      userType: user.user_type,
      avatarColor: user.avatar_color,
      avatar_url: user.avatar_url,
      languages: languages,
      tags: tags,
      permissions: this._getPermissions(user.user_type)
    };
  }

  _getPermissions(userType) {
    const perms = {
      buyer:  { canAddProperty: false, canViewAll: true,  canContact: true, canFavorite: true, canViewStats: false, color: '#3498db' },
      seller: { canAddProperty: true,  canViewAll: true,  canContact: true, canFavorite: true, canViewStats: true,  color: '#2ecc71' },
      agent:  { canAddProperty: true,  canViewAll: true,  canContact: true, canFavorite: true, canViewStats: true,  color: '#9b59b6' },
      student:{ canAddProperty: false, canViewAll: true,  canContact: true, canFavorite: true, canViewStats: false, color: '#f39c12' },
      admin:  { canAddProperty: true,  canViewAll: true,  canContact: true, canFavorite: true, canViewStats: true,  color: '#e74c3c' },
    };
    return perms[userType] || perms.buyer;
  }
}

module.exports = new UserDAO();
