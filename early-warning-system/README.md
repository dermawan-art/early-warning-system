# Early Warning System - Industrial Hygiene

Form pengukuran, Action Tracker, dan Dashboard. Data tersimpan di Cloudflare D1.

## Pasang
1. Cloudflare Dashboard > Storage & Databases > D1 > Create. Nama: `early-warning-db`.
2. Salin Database ID, tempel di `wrangler.jsonc` pada `database_id`.
3. Unggah ke GitHub, lalu Workers & Pages > Create > Import a repository.
   Nama proyek: `early-warning-system`. Deploy command: `npx wrangler deploy`.
4. Worker > Settings > Variables and Secrets > Add. Tipe: Secret, nama: `APP_PASSWORD`.

Tabel database dibuat otomatis saat pertama dipakai.

## Cadangan
Ekspor CSV secara berkala dari halaman Input & Log dan Action Tracker.
