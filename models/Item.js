const mongoose = require('mongoose');

const itemSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Nama barang wajib diisi'],
      trim: true,
    },
    category: {
      type: String,
      required: [true, 'Kategori barang wajib diisi'],
      trim: true,
    },
    quantity: {
      type: Number,
      required: [true, 'Jumlah barang wajib diisi'],
      min: [0, 'Jumlah barang tidak boleh kurang dari 0'],
    },
    unit: {
      type: String,
      default: 'pcs',
      trim: true,
    },
    entryDate: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model('Item', itemSchema);
