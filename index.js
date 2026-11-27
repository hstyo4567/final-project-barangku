require('dotenv').config();
const express = require('express');
const cors = require('cors');
const connectDB = require('./config/db');
const itemRoutes = require('./routes/itemRoutes');

const app = express();
const PORT = process.env.PORT || 5000;

// Koneksi ke MongoDB
connectDB();

// Middleware global
app.use(cors());
app.use(express.json());
app.use(express.static('public'));

// Root endpoint untuk cek status server
app.get('/', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Selamat datang di REST API Backend Barangku!',
    endpoints: '/api/items',
  });
});

// Routing API barang
app.use('/api/items', itemRoutes);

// Handler untuk route yang tidak ditemukan
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `Endpoint ${req.method} ${req.originalUrl} tidak ditemukan`,
  });
});

app.listen(PORT, () => {
  console.log(`Server Barangku berjalan pada http://localhost:${PORT}`);
});
