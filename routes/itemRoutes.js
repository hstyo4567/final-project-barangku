const express = require('express');
const router = express.Router();
const {
  createItem,
  getAllItems,
  getItemById,
  updateItem,
  deleteItem,
  fifoOutItem,
  getAiInsight,
} = require('../controllers/itemController');

// Endpoint statis harus didefinisikan sebelum parameter dinamis /:id
router.post('/fifo-out', fifoOutItem);
router.get('/ai-insight', getAiInsight);

// Endpoint CRUD standar
router.post('/', createItem);
router.get('/', getAllItems);
router.get('/:id', getItemById);
router.put('/:id', updateItem);
router.delete('/:id', deleteItem);

module.exports = router;
