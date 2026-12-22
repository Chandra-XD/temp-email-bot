# Temp Email Bot

Bot Telegram temp-mail terima-saja. User kirim alamat bebas di subdomain
yang kamu siapkan, bot memantau alamat itu selama 5 menit, lalu meneruskan
email yang masuk ke chat peminta — lengkap dengan kode OTP (tombol
"Salin kode") dan semua link di email (tombol "Buka link").

## Fitur

- Kirim alamat bebas → bot pantau 5 menit; alamat baru menimpa pantauan lama
  dan timer mulai ulang
- `/acak` — bot pilihkan alamat acak dari salah satu subdomain
- `/stop` — berhenti memantau
- `/start` — penjelasan cara pakai
- Cek Inbox **dan** Spam Gmail (email diteruskan ke Gmail, dibaca lewat IMAP)
- Body email diteruskan utuh, tiap email baru jadi pesan terpisah

## Cara pakai buat user bot

1. Buka bot di Telegram, kirim `/start`.
2. Kirim alamat bebas, misal `sjshsh@mail.domainkamu.com`, atau ketik
   `/acak` buat dibikinkan alamat acak.
3. Pakai alamat itu buat daftar/login di aplikasi atau website.
4. Email verifikasi/OTP yang masuk diteruskan bot ke chat kamu.
5. Pantauan berlaku 5 menit. Kirim alamat baru buat ganti, `/stop` buat berhenti.

## Cara bikin versi kamu sendiri

Butuh: domain sendiri, akun Gmail, bot Telegram, dan Node.js 18+.

### 1. Siapkan subdomain temp-mail

Bot ini terima-saja: semua email ke alamat apa pun di subdomain kamu
diteruskan (catch-all) ke satu Gmail. Cara yang dipakai repo ini:
[Forward Email](https://forwardemail.net) (gratis).

1. Tentukan subdomain, misal `mail.domainkamu.com`.
2. Di Forward Email, tambahkan subdomain itu dan arahkan catch-all-nya
   ke alamat Gmail kamu. Ikuti petunjuk DNS yang mereka kasih
   (record MX + TXT di DNS domain kamu, misal di Cloudflare).
3. Tes: kirim email ke `tes@mail.domainkamu.com`, pastikan masuk ke Gmail
   (cek juga folder Spam).

Boleh pakai lebih dari satu subdomain, tinggal ulangi langkah di atas.

### 2. Bikin bot Telegram

1. Chat [@BotFather](https://t.me/BotFather), kirim `/newbot`.
2. Ikuti petunjuknya, simpan token bot yang dikasih.

### 3. Bikin App Password Gmail

Bot membaca Gmail lewat IMAP, jadi butuh App Password (bukan password akun):

1. Aktifkan verifikasi 2 langkah di akun Google kamu.
2. Buka [myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords),
   bikin App Password baru, simpan 16 karakternya.

### 4. Clone dan jalanin

```bash
git clone https://github.com/Chandra-XD/temp-email-bot.git
cd temp-email-bot
npm install
cp .env.example .env
```

Isi `.env`:

| Variabel | Isi |
|---|---|
| `BOT_TOKEN` | Token bot dari BotFather |
| `GMAIL_USER` | Alamat Gmail tujuan forward |
| `GMAIL_APP_PASSWORD` | App Password Gmail dari langkah 3 |
| `TEMP_DOMAINS` | Subdomain kamu, pisahkan koma kalau lebih dari satu. Contoh: `mail.domainkamu.com,mail2.domainkamu.com` |

Lalu jalanin:

```bash
node bot.js
```

Bot jalan selama prosesnya hidup. Buat jalan terus, taruh di VPS/server
kecil pakai `tmux`, `screen`, `nohup`, atau process manager favoritmu.

## Catatan

- Jangan pernah commit file `.env` — sudah masuk `.gitignore`.
- Satu token bot hanya boleh dijalankan satu copy dalam satu waktu,
  kalau dua copy jalan bareng mereka akan rebutan update.
- Ini bot terima-saja: tidak bisa kirim/balas email.
- Pakai buat verifikasi yang sah saja ya.
