# Report Portal (Express + Handlebars)

## Jalankan
```bash
npm install
npm start          # http://localhost:3000
```

## Halaman
- `/dashboard` : upload, edit, dan hapus report; nomor dokumen harus unik. Pada edit, file PDF boleh diganti atau dikosongkan agar file lama dipertahankan.
- `/report/<nomor>` : halaman download, nomor report terisi & terkunci (link ini yang dibagikan).
- `/validator/qrvalidator` : halaman utama download dengan nomor report bisa diketik manual.
- `/` : redirect ke `/validator/qrvalidator`.

File PDF disimpan di `uploads/` (nama acak), data di `data/reports.json`.

## Ganti brand (environment variable)
| Variable | Default | Keterangan |
|---|---|---|
| `LOGO_URL` | /img/logo.png | Logo di atas form. Cukup timpa file `public/img/logo.png` dengan logo kamu (tinggi tampil 40px, lebar mengikuti) |
| `BRAND_NAME` | MYBRAND | Dipakai untuk alt logo, judul tab, dan teks footer |
| `PRODUCT_NAME` | Reports | Dipakai untuk judul tab dan teks footer |
| `SUPPORT_EMAIL` | support@example.com | Email di footer |
| `ABOUT_URL` / `ABOUT_LABEL` | `#` / ABOUT US | Link di footer |
| `PORT` | 3000 | |

Contoh: `BRAND_NAME=ACME PRODUCT_NAME=Docs SUPPORT_EMAIL=it@acme.co npm start`

## Catatan
Dashboard tidak memakai login, jadi siapa pun yang tahu URL `/dashboard` bisa upload dan menghapus report.
Sebelum online, minimal lindungi path tersebut (Basic Auth di Nginx, IP whitelist, atau VPN).
