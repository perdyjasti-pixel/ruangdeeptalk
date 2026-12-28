# Ruang DeepTalk

Web tanya jawab dan *deep talk* bergaya cerita retro pixel dengan 5 teman cerita, kartu pertanyaan, catatan pribadi lokal, mode berdua, dan fitur buat kartu sendiri.

## Cara Menjalankan Lokal
1. **Dengan Node.js (disarankan):**
   ```bash
   npm start
   ```
   Lalu buka `http://localhost:8080`.
2. **Langsung di browser (mode offline):** Buka file `index.html`.

## Mengaktifkan Gemini AI (`gemini-2.5-flash`)
Secara default, web berjalan dalam **Mode Cerita** (15 topik tanya jawab langsung + tanggapan fakta cerita). Untuk mengaktifkan **AI penuh seperti ChatGPT**:

1. Salin file `.env.example` menjadi `.env`.
2. Isi `GEMINI_API_KEY` dengan API key kamu dari [Google AI Studio](https://aistudio.google.com/apikey).
3. Jalankan ulang `npm start`. Indikator di web akan otomatis berubah menjadi **`✨ AI Aktif`**.

*(Untuk Cloud Run produksi, simpan `GEMINI_API_KEY` secara aman di **Secret Manager** lalu mount dengan `--set-secrets=GEMINI_API_KEY=NAMA_SECRET:latest`.)*

## Hak Cipta
Copyright © 2026 **Perdy**. Seluruh hak cipta dilindungi. Lihat file [LICENSE](./LICENSE).
