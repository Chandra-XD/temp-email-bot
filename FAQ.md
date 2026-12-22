# FAQ

Pertanyaan yang paling sering muncul waktu masang bot ini.

## Email verifikasi nggak masuk ke bot

Cek urut dari yang paling sering kejadian:

1. **Alamatnya bener nggak?** Alamat yang kamu kirim ke bot harus sama
   persis dengan alamat yang kamu pakai daftar. Salah satu huruf aja,
   bot nggak akan nemu emailnya.
2. **Pantauan masih jalan?** Bot cuma mantau 5 menit sejak alamat
   dikirim. Kalau lewat, kirim alamatnya lagi ke bot, timer mulai ulang.
3. **Emailnya nyangkut di Spam Gmail?** Bot memang cek Inbox dan Spam,
   tapi pastikan dulu email tes ke alamat acak di subdomain kamu beneran
   masuk ke Gmail tujuan forward.
4. **DNS forward-nya udah bener?** Record MX dan TXT dari Forward Email
   harus terpasang di subdomain yang kamu pakai, bukan di domain utama.
   Perubahan DNS juga butuh waktu buat menyebar, kadang sampai beberapa jam.

## Bot jalan, tapi langsung error waktu start

Biasanya `.env` belum keisi lengkap. Yang wajib ada: `BOT_TOKEN`,
`GMAIL_USER`, `GMAIL_APP_PASSWORD`, dan `TEMP_DOMAINS`.
`GMAIL_APP_PASSWORD` itu App Password 16 karakter dari Google,
bukan password akun Gmail kamu. Syaratnya verifikasi 2 langkah aktif dulu.

## Bisa kirim email keluar nggak?

Nggak bisa. Bot ini terima-saja, memang dibuat buat nerima email
verifikasi/OTP, bukan buat ngirim email.

## Satu bot bisa dipakai banyak orang?

Bisa. Tiap user punya pantauannya sendiri-sendiri, alamat baru dari user
yang sama akan menimpa pantauan lamanya dan timer 5 menit mulai ulang.

## Domainnya harus punya sendiri?

Iya. Kamu butuh domain/subdomain yang DNS-nya bisa kamu atur sendiri,
karena catch-all forward dipasang lewat record DNS.
