# Panduan Setup Bot Notifikasi Telegram `@crazypreneur_` (Gratis ±15 Menit)

Sistem ini menghubungkan **Google Sheets** (di HP Android kamu & partner) dengan **Bot Telegram** di **1 Grup Telegram Berdua**. Tidak perlu menyewa server, tidak perlu laptop menyala, dan berjalan otomatis 24/7.

---

## Ringkasan Notifikasi Otomatis yang Akan Masuk ke HP Berdua

| Jadwal (WIB) | Jenis Notifikasi | Isi Pesan |
| :--- | :--- | :--- |
| **08.00 WIB (Setiap Hari)** | Briefing Pagi | Checklist persiapan telat/hari ini, konten tayang hari ini, peringatan **H-1 besok tayang**, & ide Story harian. |
| **17.30 WIB (Setiap Hari)** | Reminder Upload H-1 Jam | *Hanya berbunyi jika hari ini ada konten belum `Published`.* Tampilkan hook, CTA ManyChat, & peringatan merah kalau belum `Siap Tayang`. |
| **09.00 WIB (Sabtu & Minggu)** | Reminder Batching | Sabtu: daftar konten minggu depan untuk **Riset & Skrip**. Minggu: daftar konten untuk **Desain & Edit**. |
| **20.00 WIB (Minggu)** | Evaluasi Mingguan | Rekap konten tayang minggu ini, target bulan berjalan dari Roadmap, & pengingat isi tab **Weekly Analytics**. |
| **Tgl 1 & Tgl 25 (Bulanan)** | Target & Payday Check | Tgl 1: Kick-off target follower/leads/sales bulan baru. Tgl 25: Checkpoint jelang tutup bulan. |

---

## Langkah 1: Upload Sheets & Share ke Partner (3 Menit)
1. Buka **[Google Sheets](https://sheets.google.com)** di browser PC/laptop (atau Chrome desktop mode).
2. Klik **Blank spreadsheet** → menu **File → Import → Upload** → pilih file `Crazypreneur_Content_Management_System.xlsx` → pilih **Replace spreadsheet** → klik **Import data**.
3. Pastikan nama seluruh tab tetap utuh (`Checklist Persiapan`, `Content Plan Des26-Mar27`, `Story Harian & Bank Ide`, `Roadmap 12 Bulan`, `Weekly Analytics`).
4. Klik tombol **Share** di kanan atas → masukkan email partner → ubah akses menjadi **Editor**.
5. Pastikan kamu dan partner sama-sama menginstal aplikasi **Google Sheets** di HP Android agar bisa edit/pantau kapan saja.

---

## Langkah 2: Buat Bot Telegram & Grup Berdua (4 Menit)
1. Buka aplikasi **Telegram** di HP Android → cari akun resmi **`@BotFather`** (centang biru).
2. Kirim pesan `/newbot` → ikuti instruksi:
   * Nama bot: misal `Crazypreneur Reminder Bot`
   * Username bot (harus diakhiri `bot`): misal `crazypreneur_notify_bot`
3. `@BotFather` akan membalas dengan **HTTP API Token** (contoh: `7123456789:AAHxxxxxxxxxxxxxxxxxxxxxxxxx`). **Salin & simpan token ini** (jangan dibagikan ke publik).
4. **Buat Grup Telegram Baru** berisi 3 anggota: **Kamu + Partner + Bot yang baru dibuat**.
   * *Penting:* Jadikan Bot tersebut **Admin grup** (atau minimal matikan Group Privacy di `@BotFather` via `/setprivacy` → pilih bot → `Disable`) agar nanti bot bisa membaca perintah `/done` dan `/hariini`.
5. Kirim 1 pesan sembarang di dalam grup (misal: `halo bot`).
6. Buka browser dan kunjungi link ini (ganti `<BOT_TOKEN>` dengan token milikmu):
   ```text
   https://api.telegram.org/bot<BOT_TOKEN>/getUpdates
   ```
7. Cari bagian `"chat":{"id":...}` yang berjenis `"type":"group"` atau `"supergroup"`. Salin angka **`id`**-nya **termasuk tanda minus `-`** di depan (contoh: `-1002345678901` atau `-4512345678`). Itu adalah **`CHAT_ID`** grupmu.

---

## Langkah 3: Pasang Script & Aktifkan Notifikasi Otomatis (5 Menit)
1. Di halaman Google Sheets milikmu, klik menu atas **Extensions → Apps Script**.
2. Hapus kode bawaan (`function myFunction() {}`) lalu **copy-paste seluruh isi file** `Crazypreneur_Telegram_Bot.gs`.
3. Di bagian paling atas (`const CONFIG`), ganti dua baris ini dengan data dari Langkah 2:
   ```javascript
   BOT_TOKEN: '7123456789:AAHxxxxxxxxxxxxxxxxxxxxxxxxx',
   CHAT_ID: '-1002345678901',
   ```
4. Klik ikon **Save (💾)** (atau `Ctrl + S`).
5. Tutup tab Apps Script, lalu **Refresh (F5)** halaman Google Sheets. Tunggu ±5 detik hingga muncul menu baru di bar atas: **`🤖 Crazypreneur Bot`**.
6. Klik **`🤖 Crazypreneur Bot` → `1. Tes Koneksi Telegram`**.
   * *Saat pertama kali dijalankan*, Google akan meminta izin (*Authorization Required*): klik **Continue → pilih akun Google-mu → Advanced → Go to Untitled project (unsafe) → Allow**. *(Ini normal karena script milikmu sendiri, bukan aplikasi pihak ketiga).*
7. Cek Grup Telegram berdua — pesan tes `🚀 Halo Tim @crazypreneur_!` akan langsung masuk!
8. Terakhir, klik **`🤖 Crazypreneur Bot` → `2. Pasang Semua Jadwal Notifikasi (Auto)`**.
   * Selesai! Seluruh 7 jadwal pengingat otomatis WIB kini aktif 24/7.

---

## Langkah 4 (Opsional): Aktifkan Update Status Langsung dari Chat Telegram (3 Menit)
Dengan langkah ini, kamu & partner bisa mengetik perintah di Grup Telegram dari HP Android **tanpa perlu membuka Google Sheets**:
* `/hariini` → cek jadwal hari ini
* `/mingguini` → cek jadwal 7 hari ke depan
* `/deadline` → cek tugas & konten yang telat / jatuh tempo 3 hari ke depan
* `/target` → cek target bulan ini & progres
* `/done CP-001` → langsung ubah status `CP-001` di Google Sheets jadi **`Published`**
* `/status CP-001 Siap Tayang` → ubah status konten jadi `Ide` / `Scripting` / `Desain/Edit` / `Siap Tayang` / `Published`
* `/cek 1` → langsung tandai Checklist Persiapan No. 1 jadi **`Selesai`**

**Cara mengaktifkannya:**
1. Buka lagi **Extensions → Apps Script** di Google Sheets.
2. Klik tombol biru **Deploy → New deployment** di kanan atas.
3. Klik ikon gerigi di samping *Select type* → pilih **Web app**.
4. Isi pengaturan:
   * *Execute as:* **Me**
   * *Who has access:* **Anyone** *(aman, karena di dalam kode `doPost` sudah dikunci hanya memproses pesan dari `CHAT_ID` grup kalian berdua)*.
5. Klik **Deploy** → salin **Web app URL** yang muncul (berakhiran `/exec`).
6. Buka link ini sekali saja di browser (ganti `<BOT_TOKEN>` dan `<WEB_APP_URL>`):
   ```text
   https://api.telegram.org/bot<BOT_TOKEN>/setWebhook?url=<WEB_APP_URL>
   ```
7. Jika muncul tulisan `{"ok":true,"result":true,"description":"Webhook was set"}`, langsung coba ketik `/help` atau `/hariini` di Grup Telegram kalian!

---

## Tips Agar Notifikasi Tidak Pernah Terlewat di HP Android
1. **Pin Grup Telegram** di paling atas daftar chat.
2. Di HP Android (kamu & partner): Buka Grup Telegram → ketuk nama grup di atas → **Notifications → Customize**:
   * Pilih **Sound / Nada Dering khusus** yang berbeda dari chat biasa.
   * Aktifkan **Popup / High Priority Notification**.
3. Buat **Shortcut Google Sheets** di layar utama (Home Screen) Android: buka app Google Sheets → ketuk titik tiga `⋮` di samping file `Crazypreneur_Content_Management_System` → pilih **Add to Home screen**.
