const mongoose = require('mongoose');
const { GoogleGenAI } = require('@google/genai');
const Item = require('../models/Item');

const LOW_STOCK_THRESHOLD = 5;

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const handleValidationOrServerError = (res, error, defaultMessage) => {
  if (error.name === 'ValidationError' || error.name === 'CastError') {
    return res.status(400).json({
      success: false,
      message: error.message,
    });
  }

  return res.status(500).json({
    success: false,
    message: defaultMessage,
    error: error.message,
  });
};

const calculateDaysStored = (entryDate) => {
  const diffMs = Date.now() - new Date(entryDate).getTime();
  return Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
};

const analyzeInventoryMetrics = (items) => {
  const activeBatches = items
    .filter((item) => item.quantity > 0)
    .sort((a, b) => new Date(a.entryDate) - new Date(b.entryDate));

  const fifoPriority = activeBatches.slice(0, 5).map((item) => ({
    id: item._id,
    name: item.name,
    category: item.category,
    quantity: item.quantity,
    unit: item.unit,
    entryDate: item.entryDate,
    daysStored: calculateDaysStored(item.entryDate),
  }));

  // Hitung total stok gabungan per nama barang agar analisis stok menipis akurat lintas batch
  const stockByNameMap = new Map();
  for (const item of items) {
    const key = item.name.toLowerCase();
    if (!stockByNameMap.has(key)) {
      stockByNameMap.set(key, {
        name: item.name,
        category: item.category,
        totalQuantity: 0,
        unit: item.unit,
        batchCount: 0,
      });
    }
    const entry = stockByNameMap.get(key);
    entry.totalQuantity += item.quantity;
    entry.batchCount += 1;
  }

  const lowStockItems = Array.from(stockByNameMap.values())
    .filter((entry) => entry.totalQuantity <= LOW_STOCK_THRESHOLD)
    .sort((a, b) => a.totalQuantity - b.totalQuantity);

  return {
    totalBatches: items.length,
    activeBatchesCount: activeBatches.length,
    totalDistinctItems: stockByNameMap.size,
    fifoPriority,
    lowStockItems,
  };
};

const buildRuleBasedAnalysis = (metrics) => {
  if (metrics.totalBatches === 0) {
    return 'Gudang Barangku saat ini masih kosong. Belum ada data barang untuk dianalisis.';
  }

  const lines = [];

  if (metrics.fifoPriority.length > 0) {
    const oldest = metrics.fifoPriority[0];
    const fifoNames = metrics.fifoPriority
      .map(
        (item) =>
          `${item.name} (${item.quantity} ${item.unit}, masuk ${new Date(item.entryDate).toISOString().split('T')[0]}, mengendap ${item.daysStored} hari)`
      )
      .join('; ');
    lines.push(
      `Prioritas Pengeluaran FIFO: Barang paling lama mengendap adalah "${oldest.name}" (${oldest.daysStored} hari). Urutan batch terlama yang harus segera dikeluarkan: ${fifoNames}.`
    );
  } else {
    lines.push(
      'Prioritas Pengeluaran FIFO: Seluruh batch yang tercatat saat ini memiliki stok 0.'
    );
  }

  if (metrics.lowStockItems.length > 0) {
    const lowNames = metrics.lowStockItems
      .map(
        (item) =>
          `${item.name} (sisa ${item.totalQuantity} ${item.unit}, kategori ${item.category})`
      )
      .join('; ');
    lines.push(
      `Peringatan Stok Menipis (<= ${LOW_STOCK_THRESHOLD} unit): ${lowNames}. Segera lakukan restock untuk item tersebut.`
    );
  } else {
    lines.push(
      `Status Stok: Tidak ada barang dengan stok menipis (semua jenis barang memiliki stok di atas ${LOW_STOCK_THRESHOLD} unit).`
    );
  }

  return lines.join(' ');
};

/**
 * POST /api/items
 * Membuat data barang baru.
 */
const createItem = async (req, res) => {
  try {
    const { name, category, quantity, unit, entryDate } = req.body;

    const payload = { name, category, quantity };
    if (unit !== undefined) payload.unit = unit;
    if (entryDate !== undefined) payload.entryDate = entryDate;

    const newItem = await Item.create(payload);

    return res.status(201).json({
      success: true,
      message: 'Barang berhasil ditambahkan',
      data: newItem,
    });
  } catch (error) {
    return handleValidationOrServerError(
      res,
      error,
      'Terjadi kesalahan saat menambahkan barang'
    );
  }
};

/**
 * GET /api/items
 * Membaca semua barang, mendukung filter ?category= dan pengurutan ?sort=fifo.
 */
const getAllItems = async (req, res) => {
  try {
    const { category, sort } = req.query;
    const filter = {};

    if (category && category.trim() !== '') {
      filter.category = {
        $regex: new RegExp(`^${escapeRegex(category.trim())}$`, 'i'),
      };
    }

    const sortOption =
      sort && sort.toLowerCase() === 'fifo'
        ? { entryDate: 1, createdAt: 1 }
        : { createdAt: -1 };

    const items = await Item.find(filter).sort(sortOption);

    return res.status(200).json({
      success: true,
      count: items.length,
      sort: sort && sort.toLowerCase() === 'fifo' ? 'fifo' : 'latest',
      data: items,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Terjadi kesalahan saat mengambil daftar barang',
      error: error.message,
    });
  }
};

/**
 * GET /api/items/:id
 * Membaca detail 1 barang berdasarkan ID.
 */
const getItemById = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: 'Format ID barang tidak valid',
      });
    }

    const item = await Item.findById(id);

    if (!item) {
      return res.status(404).json({
        success: false,
        message: 'Barang tidak ditemukan',
      });
    }

    return res.status(200).json({
      success: true,
      data: item,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Terjadi kesalahan saat mengambil detail barang',
      error: error.message,
    });
  }
};

/**
 * PUT /api/items/:id
 * Memperbarui data barang berdasarkan ID.
 */
const updateItem = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: 'Format ID barang tidak valid',
      });
    }

    const updatedItem = await Item.findByIdAndUpdate(id, req.body, {
      new: true,
      runValidators: true,
    });

    if (!updatedItem) {
      return res.status(404).json({
        success: false,
        message: 'Barang tidak ditemukan',
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Data barang berhasil diperbarui',
      data: updatedItem,
    });
  } catch (error) {
    return handleValidationOrServerError(
      res,
      error,
      'Terjadi kesalahan saat memperbarui barang'
    );
  }
};

/**
 * DELETE /api/items/:id
 * Menghapus data barang berdasarkan ID.
 */
const deleteItem = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: 'Format ID barang tidak valid',
      });
    }

    const deletedItem = await Item.findByIdAndDelete(id);

    if (!deletedItem) {
      return res.status(404).json({
        success: false,
        message: 'Barang tidak ditemukan',
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Barang berhasil dihapus',
      data: deletedItem,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Terjadi kesalahan saat menghapus barang',
      error: error.message,
    });
  }
};

/**
 * POST /api/items/fifo-out
 * Mengurangi stok secara otomatis dari batch dengan entryDate paling lama (FIFO).
 */
const fifoOutItem = async (req, res) => {
  try {
    const { name, quantity } = req.body;
    const requestedQty = Number(quantity);

    if (
      !name ||
      typeof name !== 'string' ||
      name.trim() === '' ||
      !Number.isFinite(requestedQty) ||
      requestedQty <= 0
    ) {
      return res.status(400).json({
        success: false,
        message:
          'Field "name" (string) dan "quantity" (angka > 0) wajib diisi dengan benar',
      });
    }

    const batches = await Item.find({
      name: { $regex: new RegExp(`^${escapeRegex(name.trim())}$`, 'i') },
      quantity: { $gt: 0 },
    }).sort({ entryDate: 1, createdAt: 1 });

    const totalAvailable = batches.reduce(
      (sum, batch) => sum + batch.quantity,
      0
    );

    if (batches.length === 0 || totalAvailable < requestedQty) {
      return res.status(400).json({
        success: false,
        message: `Stok "${name.trim()}" tidak mencukupi. Tersedia: ${totalAvailable}, diminta: ${requestedQty}`,
        availableStock: totalAvailable,
        requestedQuantity: requestedQty,
      });
    }

    let remainingToDeduct = requestedQty;
    const affectedBatches = [];

    for (const batch of batches) {
      if (remainingToDeduct <= 0) break;

      const deducted = Math.min(batch.quantity, remainingToDeduct);
      batch.quantity -= deducted;
      remainingToDeduct -= deducted;

      await batch.save();

      affectedBatches.push({
        batchId: batch._id,
        name: batch.name,
        entryDate: batch.entryDate,
        deductedQuantity: deducted,
        remainingBatchQuantity: batch.quantity,
        unit: batch.unit,
      });
    }

    return res.status(200).json({
      success: true,
      message: `Berhasil mengeluarkan ${requestedQty} unit "${name.trim()}" dengan metode FIFO`,
      data: {
        itemName: name.trim(),
        totalDeducted: requestedQty,
        remainingTotalStock: totalAvailable - requestedQty,
        affectedBatches,
      },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Terjadi kesalahan saat memproses pengeluaran stok FIFO',
      error: error.message,
    });
  }
};

/**
 * GET /api/items/ai-insight
 * Menganalisis barang paling lama mengendap (prioritas FIFO) dan stok menipis
 * menggunakan Gemini API jika GEMINI_API_KEY tersedia, atau logika otomatis jika kosong.
 */
const getAiInsight = async (req, res) => {
  try {
    const items = await Item.find().sort({ entryDate: 1, createdAt: 1 });
    const metrics = analyzeInventoryMetrics(items);
    const apiKey = process.env.GEMINI_API_KEY
      ? process.env.GEMINI_API_KEY.trim()
      : '';

    if (!apiKey) {
      return res.status(200).json({
        success: true,
        source: 'rule-based',
        insight: buildRuleBasedAnalysis(metrics),
        metrics,
      });
    }

    try {
      const ai = new GoogleGenAI({ apiKey });
      const promptData = {
        totalBatches: metrics.totalBatches,
        fifoPriorityOldestBatches: metrics.fifoPriority,
        lowStockItemsThreshold5OrLess: metrics.lowStockItems,
      };

      const prompt = [
        'Kamu adalah asisten manajemen gudang "Barangku".',
        'Berdasarkan data inventaris JSON berikut, berikan analisis singkat, jelas, dan actionable dalam bahasa Indonesia mengenai:',
        '1. Barang yang paling lama mengendap dan harus diprioritaskan keluar terlebih dahulu (metode FIFO).',
        '2. Barang yang stoknya menipis atau habis sehingga perlu segera di-restock.',
        'Data inventaris:',
        JSON.stringify(promptData, null, 2),
      ].join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: prompt,
      });

      const aiText =
        response && response.text
          ? response.text.trim()
          : buildRuleBasedAnalysis(metrics);

      return res.status(200).json({
        success: true,
        source: 'gemini-ai',
        insight: aiText,
        metrics,
      });
    } catch (aiError) {
      return res.status(200).json({
        success: true,
        source: 'rule-based-fallback',
        note: `Gemini API tidak dapat digunakan (${aiError.message}), beralih ke analisis otomatis berbasis data stok.`,
        insight: buildRuleBasedAnalysis(metrics),
        metrics,
      });
    }
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Terjadi kesalahan saat membuat AI insight inventaris',
      error: error.message,
    });
  }
};

module.exports = {
  createItem,
  getAllItems,
  getItemById,
  updateItem,
  deleteItem,
  fifoOutItem,
  getAiInsight,
};
