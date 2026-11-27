# Barangku REST API Backend

**Barangku** adalah REST API backend untuk manajemen inventaris barang gudang berbasis Node.js, ExpressJS, dan MongoDB (Mongoose). Selain operasi CRUD standar, Barangku dilengkapi dengan fitur pengeluaran stok otomatis menggunakan metode **FIFO (First-In, First-Out)** serta fitur **AI Insight** untuk mendeteksi barang yang paling lama mengendap dan barang dengan stok menipis.

## Fitur Utama

- **CRUD Inventaris Barang**: Tambah, lihat, filter per kategori, perbarui, dan hapus data barang.
- **Pengurutan & Pengeluaran Stok FIFO**:
  - Mendukung pengurutan batch barang berdasarkan tanggal masuk (`entryDate`) terlama (`?sort=fifo`).
  - Pengurangan stok otomatis lintas batch dimulai dari batch dengan `entryDate` paling lama (`POST /api/items/fifo-out`).
- **AI Inventory Insight**:
  - Analisis otomatis barang yang paling lama mengendap (prioritas FIFO) dan barang dengan stok menipis menggunakan **Google Gemini API (`@google/genai`)** jika `GEMINI_API_KEY` diisi pada `.env`.
  - Fallback otomatis ke analisis berbasis logika data stok apabila `GEMINI_API_KEY` belum diisi.

## Teknologi & Dependencies

| Teknologi / Package | Kegunaan |
| :--- | :--- |
| **Node.js** | Runtime JavaScript server-side |
| **ExpressJS (`express`)** | Framework web untuk membangun REST API |
| **Mongoose (`mongoose`)** | ODM untuk skema data dan koneksi MongoDB |
| **dotenv (`dotenv`)** | Memuat environment variables dari file `.env` |
| **cors (`cors`)** | Mengaktifkan Cross-Origin Resource Sharing |
| **Google Gen AI SDK (`@google/genai`)** | Integrasi dengan Gemini API untuk fitur AI Insight |

## Struktur Folder

```text
.
├── config/
│   └── db.js                        # Konfigurasi koneksi MongoDB
├── controllers/
│   └── itemController.js            # Logika CRUD, FIFO, dan AI Insight
├── models/
│   └── Item.js                      # Schema Mongoose untuk koleksi items
├── routes/
│   └── itemRoutes.js                # Definisi routing API /api/items
├── .env                             # Konfigurasi environment aktif (di-ignore Git)
├── .env.example                     # Template konfigurasi environment
├── .gitignore                       # Daftar file/folder yang diabaikan Git
├── Barangku_Postman_Collection.json # Koleksi request siap import ke Postman
├── index.js                         # Entry point aplikasi Express
├── package.json                     # Metadata project dan daftar dependencies
└── README.md                        # Dokumentasi project
```

## Langkah Instalasi & Menjalankan Server

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Konfigurasi file `.env`**
   Salin `.env.example` menjadi `.env` (jika belum ada) dan pastikan variabel berikut terisi:
   ```env
   PORT=5000
   MONGO_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/barangku?retryWrites=true&w=majority
   GEMINI_API_KEY=
   ```
   > `GEMINI_API_KEY` bersifat opsional. Jika dikosongkan, endpoint `/api/items/ai-insight` akan otomatis menggunakan analisis berbasis logika data stok.

3. **Jalankan server**
   ```bash
   npm start
   ```
   Untuk mode pengembangan dengan auto-reload (Node.js v18.11+):
   ```bash
   npm run dev
   ```
   Server akan berjalan di `http://localhost:5000`.

## Daftar Endpoint API

Base URL: `http://localhost:5000`

| HTTP Method | Endpoint | Fungsi |
| :--- | :--- | :--- |
| `GET` | `/` | Mengecek status server API Barangku |
| `POST` | `/api/items` | Menambahkan batch barang baru (Status `201`) |
| `GET` | `/api/items` | Mengambil semua barang; mendukung query `?category=` dan `?sort=fifo` (Status `200`) |
| `GET` | `/api/items/:id` | Mengambil detail 1 barang berdasarkan ID (Status `200` / `404`) |
| `PUT` | `/api/items/:id` | Memperbarui data barang berdasarkan ID (Status `200` / `404`) |
| `DELETE` | `/api/items/:id` | Menghapus barang berdasarkan ID (Status `200` / `404`) |
| `POST` | `/api/items/fifo-out` | Mengurangi stok otomatis berdasarkan `name` dan `quantity` dari batch terlama / FIFO (Status `200` / `400`) |
| `GET` | `/api/items/ai-insight` | Menganalisis barang paling lama mengendap (prioritas FIFO) & stok menipis via Gemini API atau logika stok (Status `200`) |

## Pengujian dengan Postman

1. Buka aplikasi **Postman**.
2. Klik **Import** dan pilih file `Barangku_Postman_Collection.json`.
3. Gunakan variabel koleksi `baseUrl` (`http://localhost:5000`) dan `itemId` untuk request dengan parameter `:id`.
