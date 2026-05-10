const { PropertyDAO, FavoriteDAO, ReviewDAO } = require("../models");
const { haversine } = require("../utils/haversine");

exports.getAll = async (req, res) => {
  try {
    const {
      type,
      city,
      minPrice,
      maxPrice,
      bedrooms,
      keyword,
      search,
      sortBy,
      lat,
      lng,
      limit,
      offset,
    } = req.query;
    const normalizedKeyword = keyword || search;
    let properties = await PropertyDAO.findAllWithOwner({
      status: "active",
      type,
      city,
      minPrice,
      maxPrice,
      bedrooms,
      keyword: normalizedKeyword,
      limit: parseInt(limit) || 500,
      offset: parseInt(offset) || 0,
    });
    if (lat && lng) {
      const latNum = parseFloat(lat);
      const lngNum = parseFloat(lng);
      properties = properties.map((p) => ({
        ...p,
        distance: haversine(latNum, lngNum, p.lat, p.lng),
      }));
      if (sortBy === "distance")
        properties.sort((a, b) => (a.distance || 999) - (b.distance || 999));
    }
    if (sortBy === "priceAsc") properties.sort((a, b) => a.price - b.price);
    if (sortBy === "priceDesc") properties.sort((a, b) => b.price - a.price);
    if (req.user) {
      const favIds = await FavoriteDAO.getUserFavIds(req.user.id);
      properties = properties.map((p) => ({
        ...p,
        isFavorite: favIds.includes(p.id),
      }));
    }
    const total = await PropertyDAO.countWithFilters({
      status: "active",
      type,
      city,
      minPrice,
      maxPrice,
      bedrooms,
      keyword: normalizedKeyword,
    });
    res.json({ properties, total });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Erreur serveur" });
  }
};

exports.getById = async (req, res) => {
  try {
    const prop = await PropertyDAO.findByIdWithOwner(req.params.id);
    if (!prop) return res.status(404).json({ error: "Propriété non trouvée" });
    if (req.user?.id != prop.user_id) {
      await PropertyDAO.incrementViews(prop.id, req.user?.id);
    }
    if (req.user) {
      const favIds = await FavoriteDAO.getUserFavIds(req.user.id);
      prop.isFavorite = favIds.includes(prop.id);
    }
    const reviews = await ReviewDAO.getByProperty(prop.id);
    const average = await ReviewDAO.getAverage(prop.id);
    res.json({ property: { ...prop, reviews, averageRating: average } });
  } catch (err) {
    res.status(500).json({ error: "Erreur serveur" });
  }
};

exports.create = async (req, res) => {
  try {
    const {
      title,
      description,
      price,
      location,
      type,
      property_type,
      bedrooms,
      bathrooms,
      area,
      lat,
      lng,
      owner_phone,
      owner_email,
      owner_mvola,
      owner_airtel,
      owner_orange,
      images,
    } = req.body;
    if (!title || !price || !location || !type) {
      return res.status(400).json({ error: "Champs obligatoires manquants" });
    }
    const imageStorage = require('../utils/imageStorage');
    const savedImages = Array.isArray(images) && images.length > 0
      ? await imageStorage.saveBase64Images(images, 'prop', req)
      : [];
    const result = await PropertyDAO.create({
      user_id: req.user.id,
      title,
      description: description || "",
      price,
      location,
      type,
      property_type: property_type || type,
      bedrooms: bedrooms || 0,
      bathrooms: bathrooms || 0,
      area: area || 0,
      lat: lat || null,
      lng: lng || null,
      owner_phone: owner_phone || null,
      owner_email: owner_email || null,
      owner_mvola: owner_mvola || null,
      owner_airtel: owner_airtel || null,
      owner_orange: owner_orange || null,
      images: JSON.stringify(savedImages),
      status: "active",
    });
    const prop = await PropertyDAO.findById(result.insertId);
    res.status(201).json({ message: "Propriété ajoutée", property: prop });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Erreur serveur" });
  }
};

exports.update = async (req, res) => {
  try {
    const prop = await PropertyDAO.findById(req.params.id);
    if (!prop) return res.status(404).json({ error: "Non trouvée" });
    if (prop.user_id !== req.user.id && req.user.userType !== "admin") {
      return res.status(403).json({ error: "Non autorisé" });
    }
    const {
      title,
      description,
      price,
      location,
      type,
      property_type,
      bedrooms,
      bathrooms,
      area,
      lat,
      lng,
      owner_phone,
      owner_email,
      owner_mvola,
      owner_airtel,
      owner_orange,
      images,
      status,
    } = req.body;

    let finalImages;
    if (Array.isArray(images) && images.length > 0) {
      const hasNewBase64 = images.some(img => typeof img === 'string' && img.startsWith('data:image'));
      if (hasNewBase64) {
        finalImages = await require('../utils/imageStorage').saveBase64Images(images, 'prop', req);
      } else {
        finalImages = images;
      }
    } else {
      try {
        finalImages = typeof prop.images === 'string'
          ? JSON.parse(prop.images || '[]')
          : Array.isArray(prop.images) ? prop.images : [];
      } catch (e) {
        finalImages = [];
      }
    }

    await PropertyDAO.update(req.params.id, {
      title: title || prop.title,
      description: description || prop.description,
      price: price || prop.price,
      location: location || prop.location,
      type: type || prop.type,
      property_type: property_type || prop.property_type,
      bedrooms: bedrooms ?? prop.bedrooms,
      bathrooms: bathrooms ?? prop.bathrooms,
      area: area || prop.area,
      lat: lat ?? prop.lat,
      lng: lng ?? prop.lng,
      owner_phone: owner_phone || prop.owner_phone,
      owner_email: owner_email || prop.owner_email,
      owner_mvola: owner_mvola || prop.owner_mvola,
      owner_airtel: owner_airtel || prop.owner_airtel,
      owner_orange: owner_orange || prop.owner_orange,
      images: JSON.stringify(finalImages),
      status: status || prop.status,
    });
    const updated = await PropertyDAO.findById(req.params.id);
    res.json({ message: "Propriété mise à jour", property: updated });
  } catch (err) {
    res.status(500).json({ error: "Erreur serveur" });
  }
};

exports.delete = async (req, res) => {
  try {
    const prop = await PropertyDAO.findById(req.params.id);
    if (!prop) return res.status(404).json({ error: "Non trouvée" });
    if (prop.user_id !== req.user.id && req.user.userType !== "admin") {
      return res.status(403).json({ error: "Non autorisé" });
    }
    await PropertyDAO.delete(req.params.id);
    res.json({ message: "Propriété supprimée" });
  } catch (err) {
    res.status(500).json({ error: "Erreur serveur" });
  }
};

exports.toggleFavorite = async (req, res) => {
  try {
    const result = await FavoriteDAO.toggle(
      req.user.id,
      parseInt(req.params.id),
    );
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: "Erreur serveur" });
  }
};

exports.getMine = async (req, res) => {
  try {
    const properties = await PropertyDAO.getMine(req.user.id);
    res.json({ properties });
  } catch (err) {
    res.status(500).json({ error: "Erreur serveur" });
  }
};

exports.getFavorites = async (req, res) => {
  try {
    const properties = await PropertyDAO.getFavorites(req.user.id);
    res.json({ properties });
  } catch (err) {
    res.status(500).json({ error: "Erreur serveur" });
  }
};

exports.getReviews = async (req, res) => {
  try {
    const reviews = await ReviewDAO.getByProperty(req.params.id);
    const average = await ReviewDAO.getAverage(req.params.id);
    res.json({ reviews, average });
  } catch (err) {
    res.status(500).json({ error: "Erreur serveur" });
  }
};

exports.upsertReview = async (req, res) => {
  try {
    const { rating, comment } = req.body;
    if (!rating || rating < 1 || rating > 5) {
      return res.status(400).json({ error: "Note invalide (1-5)" });
    }
    await ReviewDAO.upsert(req.params.id, req.user.id, rating, comment);
    res.status(201).json({ message: "Avis enregistré" });
  } catch (err) {
    res.status(500).json({ error: "Erreur serveur" });
  }
};
