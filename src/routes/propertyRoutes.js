const express = require('express');
const router = express.Router();
const propertyController = require('../controllers/propertyController');
const { auth, optionalAuth } = require('../middleware/authMiddleware');

router.get('/', optionalAuth, propertyController.getAll);
router.get('/user/mine', auth, propertyController.getMine);
router.get('/user/favorites', auth, propertyController.getFavorites);
router.get('/:id', optionalAuth, propertyController.getById);
router.post('/', auth, propertyController.create);
router.put('/:id', auth, propertyController.update);
router.delete('/:id', auth, propertyController.delete);
router.post('/:id/favorite', auth, propertyController.toggleFavorite);
router.get('/:id/reviews', propertyController.getReviews);
router.post('/:id/reviews', auth, propertyController.upsertReview);

module.exports = router;
