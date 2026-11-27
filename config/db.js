const mongoose = require('mongoose');

/**
 * Menghubungkan aplikasi ke database MongoDB menggunakan MONGO_URI dari .env.
 */
const connectDB = async () => {
  try {
    const conn = await mongoose.connect(process.env.MONGO_URI);
    console.log(`MongoDB terhubung: ${conn.connection.host}`);
  } catch (error) {
    console.error(`Gagal terhubung ke MongoDB: ${error.message}`);
    process.exit(1);
  }
};

module.exports = connectDB;
