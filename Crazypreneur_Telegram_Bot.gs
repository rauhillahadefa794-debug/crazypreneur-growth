/**
 * ============================================================================
 * CRAZYPRENEUR (@crazypreneur_) — TELEGRAM REMINDER & CONTENT MANAGER BOT
 * ============================================================================
 * Berjalan 100% gratis di Google Sheets (Google Apps Script).
 * Kompatibel dengan: Crazypreneur_Content_Management_System.xlsx (di-import ke Google Sheets)
 *
 * FITUR OTOMATIS (Trigger WIB / Asia/Jakarta):
 *  1. 08.00 WIB (Setiap Hari)        : Briefing Pagi (Checklist, Konten Hari Ini, Peringatan H-1, Story Harian)
 *  2. 17.30 WIB (Setiap Hari)        : Reminder Upload H-1 Jam (Hanya kirim jika hari ini ada jadwal tayang)
 *  3. 09.00 WIB (Sabtu & Minggu)     : Reminder Batching (Sabtu: Skrip, Minggu: Desain/Edit minggu depan)
 *  4. 20.00 WIB (Minggu)             : Evaluasi Mingguan + Target Bulan Berjalan + Pengingat Weekly Analytics
 *  5. 08.30 WIB (Tgl 1 & 25 Bulanan) : Kick-Off Target Bulan Baru & Cek Target Payday
 *
 * FITUR INTERAKTIF DI GRUP TELEGRAM (Opsional — via Deploy Web App):
 *  - /hariini                    : Cek jadwal & checklist hari ini
 *  - /mingguini                  : Cek daftar konten 7 hari ke depan
 *  - /deadline                   : Cek tugas & konten telat / jatuh tempo 3 hari ke depan
 *  - /target                     : Cek target bulan ini & progres Weekly Analytics
 *  - /done CP-001                : Ubah status konten CP-001 jadi "Published"
 *  - /status CP-001 Siap Tayang  : Ubah status konten (Ide / Scripting / Desain/Edit / Siap Tayang / Published)
 *  - /cek 1                      : Tandai Checklist Persiapan No. 1 jadi "Selesai"
 *  - /help                       : Tampilkan daftar perintah
 * ============================================================================
 */

// ===================== 1. KONFIGURASI WAJIB DIISI =====================
const CONFIG = {
  // Dapatkan dari @BotFather di Telegram (contoh: '123456789:ABCdefGHIjklMNO...')
  BOT_TOKEN: 'ISI_BOT_TOKEN_DARI_BOTFATHER_DI_SINI',

  // ID Grup Telegram berdua (biasanya diawali tanda minus, contoh: '-1001234567890')
  CHAT_ID: 'ISI_CHAT_ID_GRUP_TELEGRAM_DI_SINI',

  // Zona waktu (WIB = Asia/Jakarta, WITA = Asia/Makassar, WIT = Asia/Jayapura)
  TIMEZONE: 'Asia/Jakarta',

  // Jam target upload utama (untuk informasi di pesan reminder)
  JAM_UPLOAD_DEFAULT: '18.30 WIB',

  // Nama tab di Google Sheets (JANGAN UBAH kecuali kamu mengganti nama tab)
  SHEETS: {
    CHECKLIST: 'Checklist Persiapan',
    CONTENT: 'Content Plan Des26-Mar27',
    STORY: 'Story Harian & Bank Ide',
    ROADMAP: 'Roadmap 12 Bulan',
    WEEKLY: 'Weekly Analytics'
  }
};

// ===================== 2. MENU CUSTOM DI GOOGLE SHEETS =====================
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('🤖 Crazypreneur Bot')
    .addItem('1. Tes Koneksi Telegram', 'tesKoneksiTelegram')
    .addItem('2. Pasang Semua Jadwal Notifikasi (Auto)', 'setupAllTriggers')
    .addSeparator()
    .addItem('3. Kirim Briefing Pagi Sekarang', 'kirimBriefingPagi')
    .addItem('4. Kirim Reminder Upload Sekarang', 'kirimReminderUpload')
    .addItem('5. Kirim Reminder Batching Sekarang', 'kirimReminderBatching')
    .addItem('6. Kirim Evaluasi Mingguan Sekarang', 'kirimEvaluasiMingguan')
    .addSeparator()
    .addItem('7. Hapus Semua Jadwal Notifikasi', 'hapusSemuaTrigger')
    .addToUi();
}

// ===================== 3. SETUP TRIGGER OTOMATIS =====================
function setupAllTriggers() {
  hapusSemuaTrigger(true);

  // 1. Briefing Pagi: Setiap hari pukul 08.00 WIB
  ScriptApp.newTrigger('kirimBriefingPagi')
    .timeBased()
    .everyDays(1)
    .atHour(8)
    .nearMinute(0)
    .inTimezone(CONFIG.TIMEZONE)
    .create();

  // 2. Reminder Upload H-1 Jam: Setiap hari pukul 17.30 WIB
  ScriptApp.newTrigger('kirimReminderUpload')
    .timeBased()
    .everyDays(1)
    .atHour(17)
    .nearMinute(30)
    .inTimezone(CONFIG.TIMEZONE)
    .create();

  // 3. Reminder Batching Sabtu (Skrip): Sabtu pukul 09.00 WIB
  ScriptApp.newTrigger('kirimReminderBatching')
    .timeBased()
    .onWeekDay(ScriptApp.WeekDay.SATURDAY)
    .atHour(9)
    .nearMinute(0)
    .inTimezone(CONFIG.TIMEZONE)
    .create();

  // 4. Reminder Batching Minggu (Desain/Edit): Minggu pukul 09.00 WIB
  ScriptApp.newTrigger('kirimReminderBatching')
    .timeBased()
    .onWeekDay(ScriptApp.WeekDay.SUNDAY)
    .atHour(9)
    .nearMinute(0)
    .inTimezone(CONFIG.TIMEZONE)
    .create();

  // 5. Evaluasi Mingguan & Isi Weekly Analytics: Minggu pukul 20.00 WIB
  ScriptApp.newTrigger('kirimEvaluasiMingguan')
    .timeBased()
    .onWeekDay(ScriptApp.WeekDay.SUNDAY)
    .atHour(20)
    .nearMinute(0)
    .inTimezone(CONFIG.TIMEZONE)
    .create();

  // 6. Cek Target Bulanan (Tgl 1 & Tgl 25): Pukul 08.30 WIB
  ScriptApp.newTrigger('kirimTargetBulanan')
    .timeBased()
    .onMonthDay(1)
    .atHour(8)
    .nearMinute(30)
    .inTimezone(CONFIG.TIMEZONE)
    .create();

  ScriptApp.newTrigger('kirimTargetBulanan')
    .timeBased()
    .onMonthDay(25)
    .atHour(9)
    .nearMinute(0)
    .inTimezone(CONFIG.TIMEZONE)
    .create();

  const msg = '✅ <b>Semua Jadwal Notifikasi Otomatis Aktif!</b>\n\n'
    + '• <b>08.00 WIB (Harian)</b>: Briefing Pagi + Checklist + Story\n'
    + '• <b>17.30 WIB (Harian)</b>: Reminder Upload H-1 Jam\n'
    + '• <b>09.00 WIB (Sabtu &amp; Minggu)</b>: Reminder Batching Konten\n'
    + '• <b>20.00 WIB (Minggu)</b>: Evaluasi &amp; Weekly Analytics\n'
    + '• <b>Tgl 1 &amp; 25</b>: Pengingat Target Bulanan &amp; Payday';

  kirimTelegram_(msg);
  try {
    SpreadsheetApp.getUi().alert('Berhasil! 7 jadwal notifikasi otomatis sudah terpasang & pesan konfirmasi dikirim ke Telegram.');
  } catch (e) {}
}

function hapusSemuaTrigger(silent) {
  const triggers = ScriptApp.getProjectTriggers();
  triggers.forEach(function(t) { ScriptApp.deleteTrigger(t); });
  if (!silent) {
    try {
      SpreadsheetApp.getUi().alert('Semua jadwal notifikasi otomatis telah dihapus (' + triggers.length + ' trigger).');
    } catch (e) {}
  }
}

function tesKoneksiTelegram() {
  const ok = kirimTelegram_(
    '🚀 <b>Halo Tim @crazypreneur_!</b>\n'
    + 'Koneksi Google Sheets → Telegram Bot berhasil!\n\n'
    + 'Siap menjaga konsistensi konten dan target bisnis 1 tahun ke depan 💪'
  );
  try {
    SpreadsheetApp.getUi().alert(ok ? 'Berhasil! Cek grup Telegram kamu.' : 'Gagal mengirim pesan. Pastikan BOT_TOKEN dan CHAT_ID benar.');
  } catch (e) {}
}

// ===================== 4. FUNGSI NOTIFIKASI TERJADWAL =====================

/**
 * BRIEFING PAGI (08.00 WIB)
 * Menampilkan: Checklist hari ini/telat, Konten tayang hari ini, Peringatan H-1, & Story Harian
 */
function kirimBriefingPagi() {
  const todayStr = getDateOffsetStr_(0);
  const tomorrowStr = getDateOffsetStr_(1);
  const hariIni = getIndoDayName_(new Date());

  const lines = [];
  lines.push('☀️ <b>BRIEFING PAGI @crazypreneur_</b>');
  lines.push('📅 ' + hariIni + ', ' + formatDisplayDate_(todayStr));
  lines.push('━━━━━━━━━━━━━━━━━━');

  // 1. Cek Checklist Persiapan (Hari ini & Overdue)
  const checklists = getChecklistData_();
  const dueToday = checklists.filter(function(c) { return c.status !== 'Selesai' && c.tanggal === todayStr; });
  const overdue = checklists.filter(function(c) { return c.status !== 'Selesai' && c.tanggal && c.tanggal < todayStr; });

  if (overdue.length > 0) {
    lines.push('\n🚨 <b>CHECKLIST TELAT (OVERDUE):</b>');
    overdue.forEach(function(c) {
      lines.push('• [#' + c.no + '] ' + escHtml_(c.tugas) + ' <i>(Target: ' + c.tanggal + ')</i>');
    });
  }
  if (dueToday.length > 0) {
    lines.push('\n📋 <b>DEADLINE PERSIAPAN HARI INI:</b>');
    dueToday.forEach(function(c) {
      lines.push('• [#' + c.no + '] <b>' + escHtml_(c.tugas) + '</b> (' + escHtml_(c.prioritas) + ')');
    });
  }

  // 2. Cek Jadwal Konten Hari Ini & Besok (H-1)
  const posts = getContentData_();
  const postToday = posts.filter(function(p) { return p.tanggal === todayStr; });
  const postTomorrow = posts.filter(function(p) { return p.tanggal === tomorrowStr; });

  if (postToday.length > 0) {
    lines.push('\n🎬 <b>JADWAL UPLOAD HARI INI (' + CONFIG.JAM_UPLOAD_DEFAULT + '):</b>');
    postToday.forEach(function(p) {
      const icon = statusIcon_(p.status);
      const momen = p.momen && p.momen !== 'Reguler' ? ' ⭐ <i>[' + escHtml_(p.momen) + ']</i>' : '';
      lines.push(icon + ' <b>' + escHtml_(p.id) + '</b> (' + escHtml_(p.format) + ' | ' + escHtml_(p.funnel) + ')' + momen);
      lines.push('   Hook: <i>"' + escHtml_(p.hook) + '"</i>');
      lines.push('   Status: <b>' + escHtml_(p.status) + '</b> | CTA: ' + escHtml_(p.cta));
    });
  } else {
    lines.push('\n🎬 <b>Upload Feed Hari Ini:</b> Tidak ada jadwal tayang (fokus produksi/interaksi).');
  }

  if (postTomorrow.length > 0) {
    lines.push('\n⏳ <b>BESOK TAYANG (H-1):</b>');
    postTomorrow.forEach(function(p) {
      const warn = (p.status !== 'Siap Tayang' && p.status !== 'Published') ? ' ⚠️ <b>SEGERA SELESAIKAN!</b>' : ' ✅';
      lines.push('• <b>' + escHtml_(p.id) + '</b> (' + escHtml_(p.format) + ') — Status: <b>' + escHtml_(p.status) + '</b>' + warn);
      lines.push('   <i>"' + escHtml_(p.hook) + '"</i>');
    });
  }

  // 3. Story Harian
  const story = getStoryForDay_(hariIni);
  if (story) {
    lines.push('\n📱 <b>STORY HARIAN (' + hariIni.toUpperCase() + '):</b>');
    lines.push('• Tema: <b>' + escHtml_(story.tema) + '</b> (' + escHtml_(story.stiker) + ')');
    lines.push('• Ide: ' + escHtml_(story.contoh));
  }

  lines.push('\n💡 <i>Update cepat dari grup: ketik</i> <code>/done CP-001</code> <i>atau</i> <code>/cek 1</code>');
  kirimTelegram_(lines.join('\n'));
}

/**
 * REMINDER UPLOAD H-1 JAM (17.30 WIB)
 * Hanya mengirim notifikasi jika hari ini ada konten yang belum berstatus "Published"
 */
function kirimReminderUpload() {
  const todayStr = getDateOffsetStr_(0);
  const posts = getContentData_().filter(function(p) {
    return p.tanggal === todayStr && p.status !== 'Published';
  });

  if (posts.length === 0) return; // Tidak spam jika tidak ada jadwal / sudah Published

  const lines = [];
  lines.push('⏰ <b>PENGINGAT UPLOAD — 1 JAM LAGI (' + CONFIG.JAM_UPLOAD_DEFAULT + ')!</b>');
  lines.push('━━━━━━━━━━━━━━━━━━');

  posts.forEach(function(p) {
    const ready = (p.status === 'Siap Tayang');
    if (ready) {
      lines.push('\n✅ <b>' + escHtml_(p.id) + ' SIAP TAYANG!</b> (' + escHtml_(p.format) + ')');
    } else {
      lines.push('\n🚨 <b>URGENT! ' + escHtml_(p.id) + ' BELUM SIAP TAYANG!</b> (Status: ' + escHtml_(p.status) + ')');
    }
    lines.push('• Pilar/Funnel: ' + escHtml_(p.pilar) + ' | ' + escHtml_(p.funnel));
    if (p.momen && p.momen !== 'Reguler') {
      lines.push('• Momen: ⭐ <b>' + escHtml_(p.momen) + '</b>');
    }
    lines.push('• Hook: <i>"' + escHtml_(p.hook) + '"</i>');
    lines.push('• CTA / ManyChat: <code>' + escHtml_(p.cta) + '</code>');
    if (p.draftLink) {
      lines.push('• Link Draft: ' + escHtml_(p.draftLink));
    }
  });

  lines.push('\n📌 <b>Checklist Sebelum Post:</b>');
  lines.push('1. Cek typo di cover & caption');
  lines.push('2. Pastikan trigger ManyChat aktif');
  lines.push('3. Siapkan 15 menit setelah tayang untuk balas komentar awal');
  lines.push('\nKalau sudah tayang, ketik: <code>/done ' + escHtml_(posts[0].id) + '</code>');

  kirimTelegram_(lines.join('\n'));
}

/**
 * REMINDER BATCHING (Sabtu 09.00 WIB & Minggu 09.00 WIB)
 */
function kirimReminderBatching() {
  const hari = getIndoDayName_(new Date());
  const startStr = getDateOffsetStr_(1);
  const endStr = getDateOffsetStr_(7);
  const upcoming = getContentData_().filter(function(p) {
    return p.tanggal >= startStr && p.tanggal <= endStr;
  });

  const lines = [];
  if (hari === 'Sabtu') {
    lines.push('✍️ <b>WAKTUNYA BATCHING SABTU: RISET &amp; SKRIP (2 JAM)</b>');
    lines.push('Target: Semua konten 7 hari ke depan minimal berstatus <b>Scripting</b> selesai hari ini.');
  } else {
    lines.push('🎨 <b>WAKTUNYA BATCHING MINGGU: DESAIN &amp; EDIT (3-4 JAM)</b>');
    lines.push('Target: Semua konten minggu depan jadi <b>Siap Tayang</b> &amp; dijadwalkan di Meta Business Suite.');
  }
  lines.push('━━━━━━━━━━━━━━━━━━');

  if (upcoming.length === 0) {
    lines.push('Belum ada jadwal konten tercatat di 7 hari ke depan. Cek tab Content Plan!');
  } else {
    upcoming.forEach(function(p) {
      const momen = p.momen && p.momen !== 'Reguler' ? ' [' + escHtml_(p.momen) + ']' : '';
      lines.push(statusIcon_(p.status) + ' <b>' + escHtml_(p.id) + '</b> (' + p.tanggal + ' | ' + escHtml_(p.format) + ')' + momen);
      lines.push('   ' + escHtml_(p.hook) + ' — <i>[' + escHtml_(p.status) + ']</i>');
    });
  }

  lines.push('\n🔥 <i>Konsisten batching = anti vakum 1 tahun!</i>');
  kirimTelegram_(lines.join('\n'));
}

/**
 * EVALUASI MINGGUAN (Minggu 20.00 WIB)
 */
function kirimEvaluasiMingguan() {
  const startWeek = getDateOffsetStr_(-6);
  const todayStr = getDateOffsetStr_(0);
  const postsWeek = getContentData_().filter(function(p) {
    return p.tanggal >= startWeek && p.tanggal <= todayStr;
  });

  const published = postsWeek.filter(function(p) { return p.status === 'Published'; }).length;
  const missed = postsWeek.filter(function(p) { return p.status !== 'Published'; });

  const lines = [];
  lines.push('📊 <b>EVALUASI MINGGUAN @crazypreneur_</b>');
  lines.push('Periode: ' + startWeek + ' s.d. ' + todayStr);
  lines.push('━━━━━━━━━━━━━━━━━━');
  lines.push('• Konten Terjadwal Minggu Ini: <b>' + postsWeek.length + '</b>');
  lines.push('• Sudah Published: <b>' + published + ' / ' + postsWeek.length + '</b>');

  if (missed.length > 0) {
    lines.push('\n⚠️ <b>Belum Ditandai Published:</b>');
    missed.forEach(function(p) {
      lines.push('• ' + escHtml_(p.id) + ' (' + p.tanggal + ') — Status: ' + escHtml_(p.status));
    });
  }

  // Ambil target bulan berjalan dari Roadmap 12 Bulan
  const rm = getCurrentMonthRoadmap_();
  if (rm) {
    lines.push('\n🎯 <b>TARGET BULAN INI (' + escHtml_(rm.bulan) + '):</b>');
    lines.push('• Fokus Produk: ' + escHtml_(rm.produk));
    lines.push('• Target New Follower: <b>+' + formatNumber_(rm.newFol) + '</b> (Kumulatif: ' + formatNumber_(rm.cumFol) + ')');
    lines.push('• Target Leads: <b>' + formatNumber_(rm.leads) + '</b> | Target Sales: <b>' + formatNumber_(rm.sales) + ' unit</b>');
  }

  lines.push('\n📝 <b>TUGAS MALAM INI (10 MENIT):</b>');
  lines.push('1. Buka Google Sheets tab <b>Weekly Analytics</b>');
  lines.push('2. Isi Follower Akhir, Reach, Saves, Profile Visits, Leads &amp; Sales minggu ini');
  lines.push('3. Cek kolom <b>Status Evaluasi</b> otomatis dan tentukan 1 perbaikan untuk minggu depan!');

  kirimTelegram_(lines.join('\n'));
}

/**
 * PENGINGAT TARGET BULANAN (Tanggal 1 & Tanggal 25)
 */
function kirimTargetBulanan() {
  const now = new Date();
  const day = Number(Utilities.formatDate(now, CONFIG.TIMEZONE, 'd'));
  const rm = getCurrentMonthRoadmap_();
  if (!rm) return;

  const lines = [];
  if (day <= 5) {
    lines.push('🚀 <b>KICK-OFF BULAN BARU: ' + escHtml_(rm.bulan).toUpperCase() + '</b>');
  } else {
    lines.push('💰 <b>CHECKPOINT PAYDAY (TGL 25): ' + escHtml_(rm.bulan).toUpperCase() + '</b>');
  }
  lines.push('━━━━━━━━━━━━━━━━━━');
  lines.push('• Fase: <b>' + escHtml_(rm.fase) + '</b>');
  lines.push('• Momen Besar: ' + escHtml_(rm.momen));
  lines.push('• Fokus Produk: ' + escHtml_(rm.produk));
  lines.push('• Target Follower Baru: <b>+' + formatNumber_(rm.newFol) + '</b>');
  lines.push('• Target Leads Baru: <b>' + formatNumber_(rm.leads) + '</b>');
  lines.push('• Target Sales: <b>' + formatNumber_(rm.sales) + ' unit</b> (Est. Rp ' + formatNumber_(rm.revenue) + ')');
  lines.push('\n' + (day <= 5 ? '🔥 Semangat kejar target bulan ini!' : '📌 Sisa 5-6 hari di bulan ini — dorong konten BoFu &amp; follow-up leads!'));

  kirimTelegram_(lines.join('\n'));
}

// ===================== 5. API SYNC REAL-TIME APLIKASI & WEBHOOK TELEGRAM =====================
function getSyncStateSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error('Script tidak terikat ke Google Sheets. Buka Google Sheets -> Extensions -> Apps Script.');
  let sh = ss.getSheetByName('_AppSyncState');
  if (!sh) {
    sh = ss.insertSheet('_AppSyncState');
    sh.hideSheet();
  }
  return sh;
}

function batchSyncStatusesToSheets_(mergedChecklist, mergedContent) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) return;

  // 1. Batch update Checklist Persiapan (1 baca + 1 tulis = super cepat!)
  const chkSh = ss.getSheetByName(CONFIG.SHEETS.CHECKLIST);
  if (chkSh && chkSh.getLastRow() >= 5 && Array.isArray(mergedChecklist) && mergedChecklist.length) {
    const chkMap = {};
    mergedChecklist.forEach(function(item) {
      if (item.no && item.status) chkMap[String(item.no).trim()] = item.status;
    });
    const numRows = chkSh.getLastRow() - 4;
    const ids = chkSh.getRange(5, 1, numRows, 1).getValues();
    const statuses = chkSh.getRange(5, 6, numRows, 1).getValues();
    let changed = false;
    for (var i = 0; i < numRows; i++) {
      const k = String(ids[i][0]).trim();
      if (chkMap[k] && statuses[i][0] !== chkMap[k]) {
        statuses[i][0] = chkMap[k];
        changed = true;
      }
    }
    if (changed) chkSh.getRange(5, 6, numRows, 1).setValues(statuses);
  }

  // 2. Batch update Content Plan Des26-Mar27 (1 baca + 1 tulis = super cepat!)
  const cntSh = ss.getSheetByName(CONFIG.SHEETS.CONTENT);
  if (cntSh && cntSh.getLastRow() >= 5 && Array.isArray(mergedContent) && mergedContent.length) {
    const cntMap = {};
    mergedContent.forEach(function(item) {
      if (item.id && item.status) cntMap[String(item.id).trim().toUpperCase()] = item.status;
    });
    const numRows = cntSh.getLastRow() - 4;
    const ids = cntSh.getRange(5, 1, numRows, 1).getValues();
    const statuses = cntSh.getRange(5, 12, numRows, 1).getValues();
    let changed = false;
    for (var j = 0; j < numRows; j++) {
      const k = String(ids[j][0]).trim().toUpperCase();
      if (cntMap[k] && statuses[j][0] !== cntMap[k]) {
        statuses[j][0] = cntMap[k];
        changed = true;
      }
    }
    if (changed) cntSh.getRange(5, 12, numRows, 1).setValues(statuses);
  }
}

function doGet(e) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    if (!ss) throw new Error('Script tidak terikat ke Google Sheets. Buat lewat Extensions -> Apps Script dari dalam file Sheets.');

    const action = (e && e.parameter && e.parameter.action) ? e.parameter.action : 'pull';
    if (action === 'pull') {
      const liveChecklist = getChecklistData_();
      const liveContent = getContentData_();
      let savedMeta = { updatedAt: 0, weekly: null, fullChecklist: null, fullContent: null };

      const syncSh = ss.getSheetByName('_AppSyncState');
      if (syncSh) {
        const raw = syncSh.getRange(1, 1).getValue();
        if (raw) {
          try { savedMeta = JSON.parse(raw); } catch (err) {}
        }
      }

      const checklistOut = (Array.isArray(savedMeta.fullChecklist) && savedMeta.fullChecklist.length)
        ? savedMeta.fullChecklist.map(function(c) {
            const match = liveChecklist.find(function(x) { return String(x.no) === String(c.no); });
            if (match && match.status) c.status = match.status;
            return c;
          })
        : liveChecklist;

      const contentOut = (Array.isArray(savedMeta.fullContent) && savedMeta.fullContent.length)
        ? savedMeta.fullContent.map(function(p) {
            const match = liveContent.find(function(x) { return x.id === p.id; });
            if (match && match.status) p.status = match.status;
            return p;
          })
        : liveContent;

      const payload = {
        ok: true,
        updatedAt: Number(savedMeta.updatedAt || 0),
        checklist: checklistOut,
        content: contentOut,
        weekly: savedMeta.weekly || null
      };
      return ContentService.createTextOutput(JSON.stringify(payload))
        .setMimeType(ContentService.MimeType.JSON);
    }
    return ContentService.createTextOutput(JSON.stringify({ ok: true, status: 'Crazypreneur Bot Active' }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ ok: false, error: String(err) }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents);

    // A. Permintaan Auto-Sync dari Aplikasi Desktop / HP (PWA Crazypreneur Hub)
    if (body && body.action === 'push') {
      const nowTs = Math.max(Number(body.updatedAt) || 0, Date.now());
      const syncSh = getSyncStateSheet_();
      let prevState = { updatedAt: 0, fullChecklist: [], fullContent: [], weekly: null };
      const rawPrev = syncSh.getRange(1, 1).getValue();
      if (rawPrev) {
        try { prevState = JSON.parse(rawPrev); } catch (err) {}
      }

      const mergedChecklist = mergeItemsByTs_(prevState.fullChecklist, body.checklist, 'no');
      const mergedContent = mergeItemsByTs_(prevState.fullContent, body.content, 'id');

      // Simpan snapshot lengkap dulu (atomic & instan), lalu batch-update Sheets asli
      syncSh.getRange(1, 1).setValue(JSON.stringify({
        updatedAt: nowTs,
        fullChecklist: mergedChecklist,
        fullContent: mergedContent,
        weekly: body.weekly || prevState.weekly || null
      }));

      batchSyncStatusesToSheets_(mergedChecklist, mergedContent);

      if (Array.isArray(body.weekly)) {
        syncWeeklyToSheet_(body.weekly);
      }

      return ContentService.createTextOutput(JSON.stringify({ ok: true, updatedAt: nowTs }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    if (body && body.action === 'sendAlert' && body.message) {
      const sent = kirimTelegram_(body.message);
      return ContentService.createTextOutput(JSON.stringify({ ok: sent }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    // B. Permintaan Webhook dari Grup Telegram
    const update = body;
    const msg = update.message || update.edited_message;
    if (!msg || !msg.text) return ContentService.createTextOutput('OK');

    // KEAMANAN: Hanya proses pesan dari grup resmi kamu & partner!
    if (String(msg.chat.id) !== String(CONFIG.CHAT_ID)) {
      return ContentService.createTextOutput('UNAUTHORIZED');
    }

    const rawText = msg.text.trim();
    // Hilangkan @NamaBot jika dipanggil di grup (misal /hariini@CrazypreneurBot)
    const parts = rawText.split(/\s+/);
    const cmd = parts[0].split('@')[0].toLowerCase();

    if (cmd === '/help' || cmd === '/start') {
      kirimTelegram_(
        '🤖 <b>PERINTAH BOT @crazypreneur_</b>\n\n'
        + '• <code>/hariini</code> — Jadwal konten, checklist &amp; story hari ini\n'
        + '• <code>/mingguini</code> — Daftar konten 7 hari ke depan\n'
        + '• <code>/deadline</code> — Tugas &amp; konten telat / 3 hari ke depan\n'
        + '• <code>/target</code> — Target bulan ini &amp; progres terakhir\n'
        + '• <code>/done CP-001</code> — Tandai konten sudah Published\n'
        + '• <code>/status CP-001 Siap Tayang</code> — Ubah status konten\n'
        + '• <code>/cek 1</code> — Tandai Checklist Persiapan No. 1 Selesai'
      );
    } else if (cmd === '/hariini') {
      kirimBriefingPagi();
    } else if (cmd === '/mingguini') {
      kirimDaftarMingguIni_();
    } else if (cmd === '/deadline') {
      kirimDeadlineTigaHari_();
    } else if (cmd === '/target') {
      kirimRingkasanTarget_();
    } else if (cmd === '/done' && parts[1]) {
      const res = updateStatusKonten_(parts[1].toUpperCase(), 'Published');
      kirimTelegram_(res);
    } else if (cmd === '/status' && parts[1] && parts.length >= 3) {
      const id = parts[1].toUpperCase();
      const newStatus = parts.slice(2).join(' ');
      const res = updateStatusKonten_(id, newStatus);
      kirimTelegram_(res);
    } else if (cmd === '/cek' && parts[1]) {
      const res = updateStatusChecklist_(parts[1], 'Selesai');
      kirimTelegram_(res);
    }
  } catch (err) {
    // Log error ke Apps Script execution log
    console.error(err);
  }
  return ContentService.createTextOutput('OK');
}

function kirimDaftarMingguIni_() {
  const startStr = getDateOffsetStr_(0);
  const endStr = getDateOffsetStr_(7);
  const list = getContentData_().filter(function(p) {
    return p.tanggal >= startStr && p.tanggal <= endStr;
  });

  const lines = ['🗓️ <b>JADWAL KONTEN 7 HARI KE DEPAN</b>', '━━━━━━━━━━━━━━━━━━'];
  if (list.length === 0) {
    lines.push('Tidak ada jadwal konten dalam 7 hari ke depan.');
  } else {
    list.forEach(function(p) {
      const momen = p.momen && p.momen !== 'Reguler' ? ' ⭐' + escHtml_(p.momen) : '';
      lines.push(statusIcon_(p.status) + ' <b>' + escHtml_(p.id) + '</b> (' + p.tanggal + ' | ' + escHtml_(p.format) + ')' + momen);
      lines.push('   ' + escHtml_(p.hook) + ' — <b>[' + escHtml_(p.status) + ']</b>');
    });
  }
  kirimTelegram_(lines.join('\n'));
}

function kirimDeadlineTigaHari_() {
  const endStr = getDateOffsetStr_(3);
  const overdueChecklist = getChecklistData_().filter(function(c) {
    return c.status !== 'Selesai' && c.tanggal && c.tanggal <= endStr;
  });
  const pendingContent = getContentData_().filter(function(p) {
    return p.status !== 'Published' && p.status !== 'Siap Tayang' && p.tanggal && p.tanggal <= endStr;
  });

  const lines = ['🚨 <b>DEADLINE TERDEKAT &amp; TERTUNDA (H+3)</b>', '━━━━━━━━━━━━━━━━━━'];
  if (overdueChecklist.length > 0) {
    lines.push('\n📋 <b>Checklist Persiapan Belum Selesai:</b>');
    overdueChecklist.forEach(function(c) {
      lines.push('• [#' + c.no + '] ' + escHtml_(c.tugas) + ' <i>(' + c.tanggal + ')</i>');
    });
  }
  if (pendingContent.length > 0) {
    lines.push('\n🎬 <b>Konten Belum Siap Tayang:</b>');
    pendingContent.forEach(function(p) {
      lines.push('• <b>' + escHtml_(p.id) + '</b> (' + p.tanggal + ') — Status: <b>' + escHtml_(p.status) + '</b>');
    });
  }
  if (overdueChecklist.length === 0 && pendingContent.length === 0) {
    lines.push('✅ Mantap! Tidak ada deadline mendesak atau tertunda dalam 3 hari ke depan.');
  }
  kirimTelegram_(lines.join('\n'));
}

function kirimRingkasanTarget_() {
  const rm = getCurrentMonthRoadmap_();
  const checklist = getChecklistData_();
  const doneChk = checklist.filter(function(c) { return c.status === 'Selesai'; }).length;
  const posts = getContentData_();
  const pubPosts = posts.filter(function(p) { return p.status === 'Published'; }).length;

  const lines = ['🎯 <b>RINGKASAN TARGET &amp; PROGRES</b>', '━━━━━━━━━━━━━━━━━━'];
  lines.push('• Checklist Persiapan: <b>' + doneChk + ' / ' + checklist.length + '</b> selesai');
  lines.push('• Konten Published (Des-Mar): <b>' + pubPosts + ' / ' + posts.length + '</b>');

  if (rm) {
    lines.push('\n📅 <b>Target ' + escHtml_(rm.bulan) + ' (' + escHtml_(rm.fase) + '):</b>');
    lines.push('• Produk: ' + escHtml_(rm.produk));
    lines.push('• Target Follower: <b>' + formatNumber_(rm.cumFol) + '</b> (+' + formatNumber_(rm.newFol) + ')');
    lines.push('• Target Leads: <b>' + formatNumber_(rm.leads) + '</b> | Sales: <b>' + formatNumber_(rm.sales) + ' unit</b>');
    lines.push('• Proyeksi Revenue: <b>Rp ' + formatNumber_(rm.revenue) + '</b>');
  }
  kirimTelegram_(lines.join('\n'));
}

function mergeItemsByTs_(prevArr, nextArr, keyField) {
  if (!Array.isArray(nextArr) || !nextArr.length) return Array.isArray(prevArr) ? prevArr : [];
  const map = {};
  if (Array.isArray(prevArr)) {
    prevArr.forEach(function(item) { map[String(item[keyField])] = item; });
  }
  nextArr.forEach(function(item) {
    const k = String(item[keyField]);
    const old = map[k];
    if (!old) {
      map[k] = item;
    } else {
      const oldTs = Number(old._ts || 0);
      const newTs = Number(item._ts || 0);
      if (newTs >= oldTs) map[k] = item;
    }
  });
  return Object.keys(map).map(function(k) { return map[k]; });
}

function updateStatusKonten_(id, statusBaru, skipTouch) {
  const valid = ['Ide', 'Scripting', 'Desain/Edit', 'Siap Tayang', 'Published'];
  const matched = valid.find(function(v) { return v.toLowerCase() === statusBaru.toLowerCase(); });
  if (!matched) {
    return '⚠️ Status tidak dikenal. Pilih salah satu:\n<code>Ide</code>, <code>Scripting</code>, <code>Desain/Edit</code>, <code>Siap Tayang</code>, <code>Published</code>';
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName(CONFIG.SHEETS.CONTENT);
  const lastRow = sh.getLastRow();
  if (lastRow < 5) return '⚠️ Data konten kosong.';

  const ids = sh.getRange(5, 1, lastRow - 4, 1).getValues();
  for (var i = 0; i < ids.length; i++) {
    if (String(ids[i][0]).trim().toUpperCase() === id) {
      sh.getRange(5 + i, 12).setValue(matched); // Kolom L = Status
      if (!skipTouch) touchSyncTimestamp_();
      return '✅ Status <b>' + escHtml_(id) + '</b> berhasil diubah menjadi <b>' + escHtml_(matched) + '</b> di Google Sheets!';
    }
  }
  return '❌ Konten dengan ID <b>' + escHtml_(id) + '</b> tidak ditemukan.';
}

function updateStatusChecklist_(noStr, statusBaru, skipTouch) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName(CONFIG.SHEETS.CHECKLIST);
  const lastRow = sh.getLastRow();
  if (lastRow < 5) return '⚠️ Data checklist kosong.';

  const rows = sh.getRange(5, 1, lastRow - 4, 3).getValues();
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i][0]).trim() === String(noStr).trim()) {
      sh.getRange(5 + i, 6).setValue(statusBaru); // Kolom F = Status
      if (!skipTouch) touchSyncTimestamp_();
      return '✅ Checklist <b>[#' + escHtml_(noStr) + '] ' + escHtml_(rows[i][2]) + '</b> ditandai <b>' + escHtml_(statusBaru) + '</b>!';
    }
  }
  return '❌ Checklist nomor <b>' + escHtml_(noStr) + '</b> tidak ditemukan.';
}

function syncWeeklyToSheet_(weeklyArr) {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CONFIG.SHEETS.WEEKLY);
  if (!sh) return;
  for (var i = 0; i < weeklyArr.length && i < 15; i++) {
    var w = weeklyArr[i];
    var r = 5 + i;
    if (i === 0 && Number(w.folAwal) > 0) sh.getRange(r, 4).setValue(Number(w.folAwal));
    if (Number(w.folAkhir) > 0) sh.getRange(r, 5).setValue(Number(w.folAkhir));
    if (Number(w.reach) > 0) sh.getRange(r, 9).setValue(Number(w.reach));
    if (Number(w.saves) > 0) sh.getRange(r, 11).setValue(Number(w.saves));
    if (Number(w.visits) > 0) sh.getRange(r, 13).setValue(Number(w.visits));
    if (Number(w.leads) > 0) sh.getRange(r, 14).setValue(Number(w.leads));
    if (Number(w.sales) > 0) sh.getRange(r, 16).setValue(Number(w.sales));
    if (Number(w.revenue) > 0) sh.getRange(r, 17).setValue(Number(w.revenue));
  }
}

function touchSyncTimestamp_() {
  try {
    const syncSh = getSyncStateSheet_();
    const raw = syncSh.getRange(1, 1).getValue();
    var obj = {};
    if (raw) { try { obj = JSON.parse(raw); } catch (e) {} }
    obj.updatedAt = Date.now();
    syncSh.getRange(1, 1).setValue(JSON.stringify(obj));
  } catch (e) {}
}

// ===================== 6. DATA READERS & HELPERS =====================
function getChecklistData_() {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CONFIG.SHEETS.CHECKLIST);
  if (!sh || sh.getLastRow() < 5) return [];
  const vals = sh.getRange(5, 1, sh.getLastRow() - 4, 7).getValues();
  return vals.filter(function(r) { return r[0] !== ''; }).map(function(r) {
    return {
      no: String(r[0]).trim(),
      kategori: String(r[1] || ''),
      tugas: String(r[2] || ''),
      prioritas: String(r[3] || ''),
      tanggal: normalizeDateStr_(r[4]),
      status: String(r[5] || 'Belum').trim()
    };
  });
}

function getContentData_() {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CONFIG.SHEETS.CONTENT);
  if (!sh || sh.getLastRow() < 5) return [];
  const vals = sh.getRange(5, 1, sh.getLastRow() - 4, 14).getValues();
  return vals.filter(function(r) { return r[0] !== ''; }).map(function(r) {
    return {
      id: String(r[0]).trim(),
      tanggal: normalizeDateStr_(r[1]),
      hari: String(r[2] || ''),
      fase: String(r[3] || ''),
      momen: String(r[4] || 'Reguler'),
      pilar: String(r[5] || ''),
      funnel: String(r[6] || ''),
      format: String(r[7] || ''),
      hook: String(r[8] || ''),
      status: String(r[11] || 'Ide').trim(),
      cta: String(r[12] || ''),
      draftLink: String(r[13] || '')
    };
  });
}

function getStoryForDay_(hariIndo) {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CONFIG.SHEETS.STORY);
  if (!sh) return null;
  const vals = sh.getRange(6, 1, 7, 5).getValues();
  for (var i = 0; i < vals.length; i++) {
    if (String(vals[i][0]).trim().toLowerCase() === hariIndo.toLowerCase()) {
      return {
        tema: String(vals[i][1] || ''),
        stiker: String(vals[i][2] || ''),
        contoh: String(vals[i][3] || '')
      };
    }
  }
  return null;
}

function getCurrentMonthRoadmap_() {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CONFIG.SHEETS.ROADMAP);
  if (!sh) return null;
  const bulanMap = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const now = new Date();
  const mIdx = Number(Utilities.formatDate(now, CONFIG.TIMEZONE, 'M')) - 1;
  const yr = Utilities.formatDate(now, CONFIG.TIMEZONE, 'yyyy');
  const label = bulanMap[mIdx] + ' ' + yr;

  const vals = sh.getRange(5, 1, 12, 11).getValues();
  for (var i = 0; i < vals.length; i++) {
    if (String(vals[i][0]).trim().toLowerCase() === label.toLowerCase()) {
      return {
        bulan: String(vals[i][0]),
        fase: String(vals[i][1]),
        momen: String(vals[i][2]),
        produk: String(vals[i][4]),
        newFol: Number(vals[i][5] || 0),
        cumFol: Number(vals[i][6] || 0),
        leads: Number(vals[i][7] || 0),
        sales: Number(vals[i][8] || 0),
        revenue: Number(vals[i][10] || 0)
      };
    }
  }
  return null;
}

function normalizeDateStr_(val) {
  if (!val) return '';
  if (val instanceof Date) {
    return Utilities.formatDate(val, CONFIG.TIMEZONE, 'yyyy-MM-dd');
  }
  const s = String(val).trim();
  const match = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return match ? match[0] : s;
}

function getDateOffsetStr_(daysOffset) {
  const d = new Date(Date.now() + daysOffset * 86400000);
  return Utilities.formatDate(d, CONFIG.TIMEZONE, 'yyyy-MM-dd');
}

function getIndoDayName_(dateObj) {
  const eng = Utilities.formatDate(dateObj, CONFIG.TIMEZONE, 'EEEE');
  const map = {
    Monday: 'Senin', Tuesday: 'Selasa', Wednesday: 'Rabu',
    Thursday: 'Kamis', Friday: 'Jumat', Saturday: 'Sabtu', Sunday: 'Minggu'
  };
  return map[eng] || eng;
}

function formatDisplayDate_(isoStr) {
  const bulan = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const p = isoStr.split('-');
  if (p.length !== 3) return isoStr;
  return Number(p[2]) + ' ' + bulan[Number(p[1])] + ' ' + p[0];
}

function formatNumber_(num) {
  return Number(num || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function statusIcon_(status) {
  const s = String(status || '').toLowerCase();
  if (s === 'published') return '✅';
  if (s === 'siap tayang') return '🟢';
  if (s === 'desain/edit') return '🟣';
  if (s === 'scripting') return '🟡';
  return '⚪';
}

function escHtml_(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function kirimTelegram_(htmlMessage) {
  if (!CONFIG.BOT_TOKEN || CONFIG.BOT_TOKEN.indexOf('ISI_') === 0) {
    console.error('BOT_TOKEN belum diisi di CONFIG.');
    return false;
  }
  const url = 'https://api.telegram.org/bot' + CONFIG.BOT_TOKEN + '/sendMessage';
  const payload = {
    chat_id: String(CONFIG.CHAT_ID),
    text: htmlMessage,
    parse_mode: 'HTML',
    disable_web_page_preview: true
  };
  const options = {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  };
  const res = UrlFetchApp.fetch(url, options);
  const code = res.getResponseCode();
  if (code !== 200) {
    console.error('Telegram API Error (' + code + '): ' + res.getContentText());
    return false;
  }
  return true;
}
