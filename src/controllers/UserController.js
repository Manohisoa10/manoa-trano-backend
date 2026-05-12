const { UserDAO, PropertyDAO, FavoriteDAO, MessageDAO, NotificationDAO } = require('../models');

exports.getNotifications = async (req, res) => {
  try {
    const notifications = await NotificationDAO.getByUser(req.user.id);
    res.json({ notifications });
  } catch (err) {
    res.status(500).json({ error: 'Erreur serveur' });
  }
};

exports.markAllRead = async (req, res) => {
  try {
    await NotificationDAO.markAllRead(req.user.id);
    res.json({ message: 'Tout marqué comme lu' });
  } catch (err) {
    res.status(500).json({ error: 'Erreur serveur' });
  }
};

exports.markNotifRead = async (req, res) => {
  try {
    await NotificationDAO.markRead(req.params.id, req.user.id);
    res.json({ message: 'Lu' });
  } catch (err) {
    res.status(500).json({ error: 'Erreur serveur' });
  }
};

exports.getStats = async (req, res) => {
  try {
    const user = req.user;
    const isSeller = user.userType === 'seller';
    const [props, favs, msgs, notifs, totalProps, totalUsers] = await Promise.all([
      isSeller ? PropertyDAO.getUserStats(user.id) : UserDAO.rawOne('SELECT COUNT(*) as count, COALESCE(SUM(views),0) as views, COALESCE(SUM(contacts),0) as contacts FROM properties WHERE status="active"'),
      FavoriteDAO.countByUser(user.id),
      MessageDAO.countUnread(user.id),
      NotificationDAO.countUnread(user.id),
      UserDAO.rawOne('SELECT COUNT(*) as total FROM properties WHERE status="active"'),
      UserDAO.rawOne('SELECT COUNT(*) as total FROM users')
    ]);
    res.json({
      properties: props.count || 0,
      totalViews: props.views || 0,
      totalContacts: props.contacts || 0,
      favorites: favs || 0,
      unreadMessages: msgs || 0,
      unreadNotifications: notifs || 0,
      newUsers: totalUsers ? totalUsers.total : 0
    });
  } catch (err) {
    res.status(500).json({ error: 'Erreur serveur' });
  }
};

exports.getPublicStats = async (req, res) => {
  try {
    const [users, agents, properties] = await Promise.all([
      UserDAO.rawOne('SELECT COUNT(*) as total FROM users'),
      UserDAO.rawOne("SELECT COUNT(*) as total FROM users WHERE user_type='agent'"),
      PropertyDAO.getUserStats ? UserDAO.rawOne('SELECT COUNT(*) as total FROM properties') : { total: 0 }
    ]);
    res.json({
      users: users ? users.total : 0,
      agents: agents ? agents.total : 0,
      properties: properties ? properties.total : 0
    });
  } catch (err) {
    res.status(500).json({ error: 'Erreur serveur' });
  }
};

exports.getAgents = async (req, res) => {
  try {
    const rows = await UserDAO.raw(
      `SELECT u.*,
        (SELECT COUNT(*) FROM properties WHERE user_id = u.id AND status='active') as property_count,
        (SELECT COALESCE(SUM(CASE WHEN status='sold' THEN 1 ELSE 0 END) + 10, 10) FROM properties WHERE user_id = u.id) as sold_count,
        (SELECT COALESCE(ROUND(AVG(r.rating),1),0) FROM properties p JOIN reviews r ON r.property_id = p.id WHERE p.user_id = u.id) as avg_rating
      FROM users u WHERE u.user_type=?`,
      ['agent']
    );
    const agentIds = rows.map(a => a.id);
    let tagsByAgent = {};
    if (agentIds.length) {
      const placeholders = agentIds.map(() => '?').join(',');
      const tagRows = await UserDAO.raw(
        `SELECT user_id, GROUP_CONCAT(DISTINCT type) as types FROM properties WHERE user_id IN (${placeholders}) AND type IS NOT NULL GROUP BY user_id`,
        agentIds
      );
      tagRows.forEach(r => {
        tagsByAgent[r.user_id] = r.types ? r.types.split(',').filter(Boolean) : [];
      });
    }
    const agents = rows.map(a => {
      const base = UserDAO.formatUser(a);
      let langs = [];
      if (a.languages) {
        try { langs = typeof a.languages === 'string' ? JSON.parse(a.languages) : a.languages; } catch { langs = []; }
      }
      const typeLabels = { villa: 'Villa', maison: 'Maison', appartement: 'Appart.', terrain: 'Terrain', bureau: 'Bureau', 'local commercial': 'Local comm.' };
      let tags = (tagsByAgent[a.id] || []).map(t => typeLabels[t.toLowerCase()] || t);
      if (!tags.length && a.tags) {
        try {
          var storedTags = typeof a.tags === 'string' ? JSON.parse(a.tags) : a.tags;
          if (Array.isArray(storedTags) && storedTags.length) tags = storedTags;
        } catch(e) {}
      }
      if (!tags.length && a.title) {
        const titleLower = a.title.toLowerCase();
        if (titleLower.includes('villa')) tags.push('Villa');
        if (titleLower.includes('terrain') || titleLower.includes('foncier')) tags.push('Terrain');
        if (titleLower.includes('appart')) tags.push('Appart.');
        if (titleLower.includes('bureau')) tags.push('Bureau');
        if (titleLower.includes('maison')) tags.push('Maison');
        if (titleLower.includes('commercial') || titleLower.includes('senior')) { tags = ['Villa', 'Terrain', 'Maison', 'Appart.']; }
      }
      return {
        ...base,
        title: a.title || 'Agent Immobilier',
        location: a.location || 'Madagascar',
        languages: langs,
        props: Number(a.property_count) || 0,
        sales: Number(a.sold_count) || 0,
        rating: Number(a.avg_rating) || 0,
        tags: tags,
        available: true,
        color: a.avatar_color || '#9b59b6',
        avatarColor: a.avatar_color,
        avatar_color: a.avatar_color
      };
    });
    res.json({ agents });
  } catch (err) {
    res.status(500).json({ error: 'Erreur serveur' });
  }
};

exports.getConversations = async (req, res) => {
  try {
    const messages = await MessageDAO.getConversations(req.user.id);
    res.json({ messages });
  } catch (err) {
    res.status(500).json({ error: 'Erreur serveur' });
  }
};

exports.sendMessage = async (req, res) => {
  try {
    const { receiver_id, content } = req.body;
    if (!receiver_id || !content) {
      return res.status(400).json({ error: 'Champs manquants' });
    }
    const msgId = await MessageDAO.send(req.user.id, receiver_id, content);
    await NotificationDAO.createForUser(
      receiver_id,
      `Nouveau message de ${req.user.name}`,
      'message'
    );
    res.status(201).json({ message: 'Message envoyé', id: msgId });
  } catch (err) {
    res.status(500).json({ error: 'Erreur serveur' });
  }
};

exports.markMessageRead = async (req, res) => {
  try {
    await MessageDAO.markRead(req.params.id, req.user.id);
    res.json({ message: 'Lu' });
  } catch (err) {
    res.status(500).json({ error: 'Erreur serveur' });
  }
};

exports.markAllMessagesRead = async (req, res) => {
  try {
    await MessageDAO.markAllRead(req.user.id);
    res.json({ message: 'Tout marqué comme lu' });
  } catch (err) {
    res.status(500).json({ error: 'Erreur serveur' });
  }
};
