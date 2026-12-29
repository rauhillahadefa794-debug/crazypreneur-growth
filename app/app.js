(function () {
  "use strict";

  const STORAGE_KEY = "crazypreneur_hub_v1";
  const NOTIFY_LOG_KEY = "crazypreneur_notified_v1";
  const VERSION_KEY = "crazypreneur_app_version_v1";
  const APP_VERSION = "1.3.3";
  const INDO_DAYS = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
  const INDO_MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

  let state = loadState();
  let currentMonthFilter = "ALL";
  let currentChkFilter = "ALL";
  let searchQuery = "";
  let autoPushTimer = null;
  let isSyncing = false;
  let pendingPush = false;

  function deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function loadState() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        const mergedSettings = Object.assign(deepClone(window.CP_DEFAULT_DATA.settings), parsed.settings || {});
        if (!mergedSettings.appsScriptUrl && window.CP_DEFAULT_DATA.settings.appsScriptUrl) {
          mergedSettings.appsScriptUrl = window.CP_DEFAULT_DATA.settings.appsScriptUrl;
        }
        return {
          updatedAt: Number(parsed.updatedAt || 0),
          settings: mergedSettings,
          checklist: Array.isArray(parsed.checklist) ? parsed.checklist : deepClone(window.CP_DEFAULT_DATA.checklist),
          content: Array.isArray(parsed.content) ? parsed.content : deepClone(window.CP_DEFAULT_DATA.content),
          stories: parsed.stories || deepClone(window.CP_DEFAULT_DATA.stories),
          roadmap: parsed.roadmap || deepClone(window.CP_DEFAULT_DATA.roadmap),
          weekly: Array.isArray(parsed.weekly) ? parsed.weekly : deepClone(window.CP_DEFAULT_DATA.weekly)
        };
      }
    } catch (e) {
      console.warn("Load state fallback:", e);
    }
    const def = deepClone(window.CP_DEFAULT_DATA);
    def.updatedAt = 0;
    return def;
  }

  function saveState(triggerAutoSync) {
    if (triggerAutoSync) {
      state.updatedAt = Date.now();
    }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      console.warn("Save state error:", e);
    }
    if (triggerAutoSync && (state.settings.appsScriptUrl || "").trim()) {
      scheduleAutoPush();
    }
  }

  function setSyncBadge(text, cls) {
    const el = document.getElementById("syncBadge");
    if (!el) return;
    el.textContent = text;
    el.className = "pill " + cls;
  }

  function setSyncDebug(msg, isErr) {
    const el = document.getElementById("syncDebugStatus");
    if (!el) return;
    el.textContent = msg;
    el.style.color = isErr ? "#FCA5A5" : "#6EE7B7";
  }

  function scheduleAutoPush() {
    clearTimeout(autoPushTimer);
    setSyncBadge("Menyimpan...", "pill-blue");
    autoPushTimer = setTimeout(() => {
      pushToSheets(true);
    }, 600);
  }

  function mergeByTimestamp(localArr, remoteArr, keyField) {
    if (!Array.isArray(remoteArr) || !remoteArr.length) return localArr;
    const map = new Map();
    localArr.forEach((item) => map.set(String(item[keyField]), item));
    remoteArr.forEach((rem) => {
      const k = String(rem[keyField]);
      const loc = map.get(k);
      if (!loc) {
        map.set(k, rem);
      } else {
        const locTs = Number(loc._ts || 0);
        const remTs = Number(rem._ts || 0);
        // Ambil versi yang lebih baru; jika sama-sama belum punya _ts, ikut server
        if (remTs >= locTs) {
          map.set(k, Object.assign({}, loc, rem));
        }
      }
    });
    return Array.from(map.values());
  }

  // ==================== HELPERS ====================
  function esc(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function todayIso() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function parseIsoDate(iso) {
    if (!iso) return null;
    const parts = iso.split("-").map(Number);
    if (parts.length !== 3) return null;
    return new Date(parts[0], parts[1] - 1, parts[2]);
  }

  function formatIndoDate(iso) {
    const d = parseIsoDate(iso);
    if (!d) return iso || "-";
    return `${INDO_DAYS[d.getDay()]}, ${d.getDate()} ${INDO_MONTHS[d.getMonth()]} ${d.getFullYear()}`;
  }

  function formatRp(num) {
    return "Rp " + Number(num || 0).toLocaleString("id-ID");
  }

  function formatNum(num) {
    return Number(num || 0).toLocaleString("id-ID");
  }

  function showToast(msg) {
    const el = document.getElementById("toast");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => el.classList.remove("show"), 3000);
  }

  function funnelBadge(funnel) {
    if (funnel === "ToFu") return '<span class="pill pill-blue">ToFu</span>';
    if (funnel === "MoFu") return '<span class="pill pill-amber">MoFu</span>';
    return '<span class="pill pill-green">BoFu</span>';
  }

  function playChime() {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(587.33, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.14);
      gain.gain.setValueAtTime(0.12, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.46);
    } catch (e) {}
  }

  // ==================== NOTIFICATIONS ====================
  async function requestAndNotify(title, body) {
    playChime();
    if (!("Notification" in window)) {
      showToast("Browser ini belum mendukung Notification API. Gunakan Telegram/Kalender (.ics).");
      return false;
    }
    let perm = Notification.permission;
    if (perm === "default") {
      perm = await Notification.requestPermission();
    }
    if (perm !== "granted") {
      showToast("Izin notifikasi ditolak. Aktifkan di Pengaturan Browser Android.");
      return false;
    }
    try {
      if (navigator.serviceWorker && navigator.serviceWorker.ready) {
        const reg = await navigator.serviceWorker.ready;
        if (reg && reg.showNotification) {
          reg.showNotification(title, {
            body: body,
            icon: "./icon.svg",
            badge: "./icon.svg",
            vibrate: [200, 100, 200]
          });
          return true;
        }
      }
    } catch (e) {}
    new Notification(title, { body: body, icon: "./icon.svg" });
    return true;
  }

  function checkScheduledAlarms() {
    if (!state.settings.autoNotify) return;
    if (!("Notification" in window) || Notification.permission !== "granted") return;

    const now = new Date();
    const hhmm = String(now.getHours()).padStart(2, "0") + ":" + String(now.getMinutes()).padStart(2, "0");
    const today = todayIso();
    let log = {};
    try { log = JSON.parse(localStorage.getItem(NOTIFY_LOG_KEY) || "{}"); } catch (e) {}

    if (hhmm === state.settings.morningTime && log.morning !== today) {
      log.morning = today;
      localStorage.setItem(NOTIFY_LOG_KEY, JSON.stringify(log));
      const dueChk = state.checklist.filter((c) => c.status !== "Selesai" && c.tanggal <= today).length;
      const duePost = state.content.find((p) => p.tanggal === today && p.status !== "Published");
      const msg = duePost
        ? `Hari ini tayang ${duePost.id} (${duePost.format}) jam ${state.settings.uploadTime} WIB. Checklist pending: ${dueChk}.`
        : `Cek jadwal @crazypreneur_ hari ini. Checklist pending: ${dueChk} tugas.`;
      requestAndNotify("☀️ Briefing Pagi @crazypreneur_", msg);
    }

    if (hhmm === state.settings.h1Time && log.h1 !== today) {
      const duePost = state.content.find((p) => p.tanggal === today && p.status !== "Published");
      if (duePost) {
        log.h1 = today;
        localStorage.setItem(NOTIFY_LOG_KEY, JSON.stringify(log));
        requestAndNotify(
          `⏰ 1 Jam Lagi Upload ${duePost.id}!`,
          `${duePost.hook} — Status: ${duePost.status}`
        );
      }
    }
  }

  // ==================== TELEGRAM & GOOGLE SHEETS SYNC ====================
  async function sendTelegramMessage(htmlText) {
    const token = (state.settings.telegramToken || "").trim();
    const chatId = (state.settings.telegramChatId || "").trim();
    const scriptUrl = (state.settings.appsScriptUrl || "").trim();

    if (token && chatId) {
      const url = `https://api.telegram.org/bot${encodeURIComponent(token)}/sendMessage`;
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: chatId,
          text: htmlText,
          parse_mode: "HTML",
          disable_web_page_preview: true
        })
      });
      const data = await res.json();
      if (!data.ok) throw new Error(data.description || "Telegram API error");
      return true;
    }

    if (scriptUrl) {
      const res = await fetch(scriptUrl, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({ action: "sendAlert", message: htmlText })
      });
      if (!res.ok) throw new Error("Gagal kirim via Apps Script");
      return true;
    }

    throw new Error("Isi Bot Token & Chat ID Telegram (atau Apps Script URL) di tab Setup dulu.");
  }

  function buildBriefingHtml() {
    const today = todayIso();
    const dayName = INDO_DAYS[new Date().getDay()];
    const dueChk = state.checklist.filter((c) => c.status !== "Selesai" && c.tanggal <= today);
    const nextPosts = state.content.filter((p) => p.status !== "Published" && p.tanggal >= today).slice(0, 3);
    const story = state.stories[dayName];

    const lines = [
      `📲 <b>UPDATE TIM @crazypreneur_</b>`,
      `📅 ${formatIndoDate(today)}`,
      `━━━━━━━━━━━━━━━━━━`
    ];

    if (dueChk.length > 0) {
      lines.push(`\n📋 <b>Checklist Mendesak (${dueChk.length}):</b>`);
      dueChk.slice(0, 5).forEach((c) => {
        lines.push(`• [#${c.no}] ${esc(c.tugas)} <i>(${c.tanggal})</i>`);
      });
    } else {
      lines.push(`\n✅ Tidak ada checklist telat hari ini.`);
    }

    if (nextPosts.length > 0) {
      lines.push(`\n🎬 <b>Jadwal Konten Terdekat:</b>`);
      nextPosts.forEach((p) => {
        lines.push(`• <b>${esc(p.id)}</b> (${p.tanggal} | ${esc(p.format)}) — <b>[${esc(p.status)}]</b>`);
        lines.push(`   <i>"${esc(p.hook)}"</i>`);
      });
    }

    if (story) {
      lines.push(`\n📱 <b>Story ${dayName}:</b> ${esc(story.tema)} (${esc(story.stiker)})`);
    }

    return lines.join("\n");
  }

  async function pullFromSheets(silent) {
    const scriptUrl = (state.settings.appsScriptUrl || "").trim();
    if (!scriptUrl) {
      if (!silent) showToast("Isi Google Apps Script Web App URL di tab Setup dulu.");
      return;
    }
    if (isSyncing || autoPushTimer) return;
    isSyncing = true;
    if (!silent) showToast("Menarik data terbaru dari Google Sheets...");
    try {
      const res = await fetch(scriptUrl + "?action=pull&_t=" + Date.now());
      const data = await res.json();
      if (data && data.ok) {
        const remoteTs = Number(data.updatedAt || 0);
        const shouldApply = !silent || remoteTs > Number(state.updatedAt || 0);

        if (shouldApply) {
          const prevSnap = JSON.stringify({
            c: state.checklist.map((x) => x.status),
            p: state.content.map((x) => x.status),
            w: state.weekly
          });
          if (Array.isArray(data.checklist) && data.checklist.length) {
            state.checklist = mergeByTimestamp(state.checklist, data.checklist, "no");
          }
          if (Array.isArray(data.content) && data.content.length) {
            state.content = mergeByTimestamp(state.content, data.content, "id");
          }
          if (Array.isArray(data.weekly) && data.weekly.length) {
            state.weekly = data.weekly;
          }
          if (remoteTs > 0) state.updatedAt = Math.max(Number(state.updatedAt || 0), remoteTs);
          saveState(false);
          renderAll();
          const nextSnap = JSON.stringify({
            c: state.checklist.map((x) => x.status),
            p: state.content.map((x) => x.status),
            w: state.weekly
          });
          if (!silent) {
            showToast("✅ Data berhasil disinkronkan!");
          } else if (prevSnap !== nextSnap) {
            showToast("🔄 Diperbarui otomatis dari perangkat lain!");
          }
        }
        setSyncBadge("Auto-Sync Aktif", "pill-green");
        setSyncDebug(`Terhubung OK • Cek terakhir ${new Date().toLocaleTimeString("id-ID")}`, false);
      } else {
        throw new Error((data && data.error) || "Respon tidak valid");
      }
    } catch (err) {
      setSyncBadge("Sync Error", "pill-red");
      setSyncDebug(`Gagal Pull: ${err.message}`, true);
      if (!silent) showToast("❌ Gagal Sync: " + err.message);
    } finally {
      isSyncing = false;
      if (pendingPush) {
        pendingPush = false;
        pushToSheets(true);
      }
    }
  }

  async function pushToSheets(silent) {
    const scriptUrl = (state.settings.appsScriptUrl || "").trim();
    autoPushTimer = null;
    if (!scriptUrl) {
      if (!silent) showToast("Isi Google Apps Script Web App URL di tab Setup dulu.");
      return;
    }
    if (isSyncing) {
      pendingPush = true;
      return;
    }
    isSyncing = true;
    setSyncBadge("Menyimpan...", "pill-blue");
    if (!silent) showToast("Menyimpan perubahan ke Google Sheets...");
    try {
      const res = await fetch(scriptUrl, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({
          action: "push",
          updatedAt: state.updatedAt || Date.now(),
          checklist: state.checklist,
          content: state.content,
          weekly: state.weekly
        })
      });
      const data = await res.json();
      if (data && data.ok) {
        if (data.updatedAt) {
          state.updatedAt = Number(data.updatedAt);
          saveState(false);
        }
        setSyncBadge("Auto-Sync Aktif", "pill-green");
        setSyncDebug(`Tersimpan ke Cloud • ${new Date().toLocaleTimeString("id-ID")}`, false);
        if (!silent) showToast("✅ Perubahan tersimpan ke semua perangkat!");
      } else {
        throw new Error((data && data.error) || "Respon tidak valid");
      }
    } catch (err) {
      setSyncBadge("Sync Error", "pill-red");
      setSyncDebug(`Gagal Simpan: ${err.message}`, true);
      showToast("❌ Gagal Sync ke Cloud: " + err.message);
    } finally {
      isSyncing = false;
      if (pendingPush) {
        pendingPush = false;
        pushToSheets(true);
      }
    }
  }

  // ==================== ICS CALENDAR EXPORT (GOOGLE CALENDAR ANDROID) ====================
  function pad2(n) { return String(n).padStart(2, "0"); }
  function toIcsDateTime(isoDate, hhmm) {
    const cleanDate = isoDate.replace(/-/g, "");
    const parts = (hhmm || "18:30").split(":");
    return `${cleanDate}T${pad2(parts[0])}${pad2(parts[1])}00`;
  }
  function addMinutesIcs(isoDate, hhmm, mins) {
    const p = isoDate.split("-").map(Number);
    const t = (hhmm || "18:30").split(":").map(Number);
    const dt = new Date(p[0], p[1] - 1, p[2], t[0], t[1] + mins, 0);
    return `${dt.getFullYear()}${pad2(dt.getMonth() + 1)}${pad2(dt.getDate())}T${pad2(dt.getHours())}${pad2(dt.getMinutes())}00`;
  }
  function icsEsc(str) {
    return String(str || "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
  }

  function exportIcsCalendar() {
    const lines = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Crazypreneur Hub//Content Reminder//ID",
      "CALSCALE:GREGORIAN",
      "X-WR-CALNAME:Crazypreneur Content & Target",
      "X-WR-TIMEZONE:Asia/Jakarta"
    ];

    const uploadTime = state.settings.uploadTime || "18:30";

    // 1. Checklist Persiapan (10 - 19 Des 2026) -> Alarm 09:00 WIB
    state.checklist.forEach((c) => {
      if (!c.tanggal) return;
      lines.push(
        "BEGIN:VEVENT",
        `UID:cp-chk-${c.no}@crazypreneur`,
        `DTSTART;TZID=Asia/Jakarta:${toIcsDateTime(c.tanggal, "09:00")}`,
        `DTEND;TZID=Asia/Jakarta:${toIcsDateTime(c.tanggal, "09:30")}`,
        `SUMMARY:${icsEsc(`[Persiapan #${c.no}] ${c.tugas}`)}`,
        `DESCRIPTION:${icsEsc(`Prioritas: ${c.prioritas}\\n${c.detail}`)}`,
        "BEGIN:VALARM",
        "TRIGGER:-PT30M",
        "ACTION:DISPLAY",
        "DESCRIPTION:Deadline Persiapan @crazypreneur_",
        "END:VALARM",
        "END:VEVENT"
      );
    });

    // 2. Jadwal Upload 59 Konten -> Alarm H-1 Jam & H-15 Menit
    state.content.forEach((p) => {
      if (!p.tanggal) return;
      const momenTag = p.momen && p.momen !== "Reguler" ? ` [${p.momen}]` : "";
      lines.push(
        "BEGIN:VEVENT",
        `UID:cp-post-${p.id}@crazypreneur`,
        `DTSTART;TZID=Asia/Jakarta:${toIcsDateTime(p.tanggal, uploadTime)}`,
        `DTEND;TZID=Asia/Jakarta:${addMinutesIcs(p.tanggal, uploadTime, 30)}`,
        `SUMMARY:${icsEsc(`🎬 Upload ${p.id} (${p.format})${momenTag}`)}`,
        `DESCRIPTION:${icsEsc(`Hook: ${p.hook}\\nPilar: ${p.pilar} (${p.funnel})\\nCTA: ${p.cta}`)}`,
        "BEGIN:VALARM",
        "TRIGGER:-PT60M",
        "ACTION:DISPLAY",
        `DESCRIPTION:1 Jam Lagi Upload ${p.id}!`,
        "END:VALARM",
        "BEGIN:VALARM",
        "TRIGGER:-PT15M",
        "ACTION:DISPLAY",
        `DESCRIPTION:15 Menit Lagi Upload ${p.id}!`,
        "END:VALARM",
        "END:VEVENT"
      );
    });

    // 3. Jadwal Rutin Mingguan (Sabtu Batching, Minggu Batching, Minggu Evaluasi)
    lines.push(
      "BEGIN:VEVENT",
      "UID:cp-batch-sabtu@crazypreneur",
      "DTSTART;TZID=Asia/Jakarta:20261219T090000",
      "DTEND;TZID=Asia/Jakarta:20261219T110000",
      "RRULE:FREQ=WEEKLY;BYDAY=SA;COUNT=52",
      "SUMMARY:✍️ Batching Sabtu: Riset & Skrip Konten @crazypreneur_",
      "DESCRIPTION:Tulis skrip 4-5 konten minggu depan di Google Sheets.",
      "BEGIN:VALARM", "TRIGGER:-PT15M", "ACTION:DISPLAY", "DESCRIPTION:Waktunya Batching Skrip!", "END:VALARM",
      "END:VEVENT",

      "BEGIN:VEVENT",
      "UID:cp-batch-minggu@crazypreneur",
      "DTSTART;TZID=Asia/Jakarta:20261220T090000",
      "DTEND;TZID=Asia/Jakarta:20261220T120000",
      "RRULE:FREQ=WEEKLY;BYDAY=SU;COUNT=52",
      "SUMMARY:🎨 Batching Minggu: Desain & Edit Video @crazypreneur_",
      "DESCRIPTION:Selesaikan desain Carousel & edit Faceless Reels lalu jadwalkan di Meta Business Suite.",
      "BEGIN:VALARM", "TRIGGER:-PT15M", "ACTION:DISPLAY", "DESCRIPTION:Waktunya Batching Desain/Edit!", "END:VALARM",
      "END:VEVENT",

      "BEGIN:VEVENT",
      "UID:cp-eval-minggu@crazypreneur",
      "DTSTART;TZID=Asia/Jakarta:20261220T200000",
      "DTEND;TZID=Asia/Jakarta:20261220T203000",
      "RRULE:FREQ=WEEKLY;BYDAY=SU;COUNT=52",
      "SUMMARY:📊 Evaluasi Mingguan & Isi Weekly Analytics @crazypreneur_",
      "DESCRIPTION:Isi Follower, Reach, Saves, Leads & Sales di tab Weekly Analytics.",
      "BEGIN:VALARM", "TRIGGER:-PT10M", "ACTION:DISPLAY", "DESCRIPTION:Waktunya Evaluasi Mingguan!", "END:VALARM",
      "END:VEVENT"
    );

    lines.push("END:VCALENDAR");
    const blob = new Blob([lines.join("\r\n")], { type: "text/calendar;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "Crazypreneur_Jadwal_Konten_2026_2027.ics";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    showToast("📅 File .ics berhasil diunduh! Import ke Google Calendar bersama.");
  }

  // ==================== RENDERING ====================
  function renderCountdown() {
    const now = new Date();
    const today = todayIso();
    const uploadTime = state.settings.uploadTime || "18:30";
    const [uh, um] = uploadTime.split(":").map(Number);

    // Find next unpublished content from today onward
    const upcoming = state.content
      .filter((p) => p.status !== "Published" && p.tanggal >= today)
      .sort((a, b) => a.tanggal.localeCompare(b.tanggal));

    let targetDate = new Date(2026, 11, 20, uh, um, 0);
    let title = "Comeback Launch @crazypreneur_";
    let sub = `Minggu, 20 Des 2026 • ${uploadTime} WIB`;
    let badge = "⏳ MENUJU COMEBACK";

    if (upcoming.length > 0) {
      const next = upcoming[0];
      const dt = parseIsoDate(next.tanggal);
      dt.setHours(uh, um, 0, 0);
      if (dt > now) {
        targetDate = dt;
        badge = next.tanggal === today ? "🔥 TAYANG HARI INI" : `⏳ KONTEN BERIKUTNYA (${next.id})`;
        title = next.hook;
        sub = `${formatIndoDate(next.tanggal)} • ${uploadTime} WIB • ${next.format}`;
      }
    }

    const diff = Math.max(0, targetDate.getTime() - now.getTime());
    const days = Math.floor(diff / 86400000);
    const hours = Math.floor((diff % 86400000) / 3600000);
    const mins = Math.floor((diff % 3600000) / 60000);
    const secs = Math.floor((diff % 60000) / 1000);

    document.getElementById("countdownBadge").textContent = badge;
    document.getElementById("countdownTitle").textContent = title;
    document.getElementById("countdownSub").textContent = sub;
    document.getElementById("cdDays").textContent = pad2(days);
    document.getElementById("cdHours").textContent = pad2(hours);
    document.getElementById("cdMins").textContent = pad2(mins);
    document.getElementById("cdSecs").textContent = pad2(secs);
  }

  function renderToday() {
    const today = todayIso();
    const dayName = INDO_DAYS[new Date().getDay()];
    document.getElementById("todayLabel").textContent = formatIndoDate(today);

    const hasAutoSync = !!(state.settings.appsScriptUrl || "").trim();
    const hasTg = !!(state.settings.telegramToken && state.settings.telegramChatId);
    const syncBadge = document.getElementById("syncBadge");
    if (hasAutoSync) {
      syncBadge.textContent = "Auto-Sync Aktif";
      syncBadge.className = "pill pill-green";
    } else if (hasTg) {
      syncBadge.textContent = "Telegram Siap";
      syncBadge.className = "pill pill-blue";
    } else {
      syncBadge.textContent = "Mode Lokal";
      syncBadge.className = "pill pill-amber";
    }

    // Stats
    const prepDone = state.checklist.filter((c) => c.status === "Selesai").length;
    const prepTotal = state.checklist.length || 1;
    const prepPct = Math.round((prepDone / prepTotal) * 100);
    document.getElementById("statPrepVal").textContent = `${prepDone}/${prepTotal}`;
    document.getElementById("statPrepPct").textContent = `${prepPct}% selesai`;
    document.getElementById("barPrep").style.width = `${prepPct}%`;

    const postPub = state.content.filter((p) => p.status === "Published").length;
    const postReady = state.content.filter((p) => p.status === "Siap Tayang").length;
    const postTotal = state.content.length || 1;
    const postPct = Math.round((postPub / postTotal) * 100);
    document.getElementById("statPostVal").textContent = `${postPub}/${postTotal}`;
    document.getElementById("statPostReady").textContent = `${postReady} Siap Tayang`;
    document.getElementById("barPost").style.width = `${postPct}%`;

    // Urgent deadlines (checklist overdue/today + next 3 days)
    const limitDate = new Date();
    limitDate.setDate(limitDate.getDate() + 3);
    const limitIso = `${limitDate.getFullYear()}-${pad2(limitDate.getMonth() + 1)}-${pad2(limitDate.getDate())}`;

    const urgentChks = state.checklist.filter((c) => c.status !== "Selesai" && c.tanggal && c.tanggal <= limitIso);
    document.getElementById("urgentCount").textContent = `${urgentChks.length} item`;

    const urgentEl = document.getElementById("urgentList");
    if (urgentChks.length === 0) {
      urgentEl.innerHTML = `<div class="card empty-state">✅ Tidak ada deadline persiapan mendesak dalam 3 hari ke depan.</div>`;
    } else {
      urgentEl.innerHTML = urgentChks.slice(0, 6).map((c) => {
        const isLate = c.tanggal < today;
        return `
          <div class="chk-item ${isLate ? "urgent" : ""}">
            <button class="chk-box" data-toggle-chk="${c.no}"> </button>
            <div style="flex:1;">
              <div class="chk-title">#${c.no} ${esc(c.tugas)}</div>
              <div class="chk-tags">
                <span class="pill ${isLate ? "pill-red" : "pill-amber"}">${isLate ? "Telat: " : "Target: "}${c.tanggal}</span>
                <span class="pill pill-purple">${esc(c.kategori)}</span>
              </div>
            </div>
          </div>`;
      }).join("");
    }

    // Upcoming 3 Posts
    const nextPosts = state.content
      .filter((p) => p.status !== "Published")
      .sort((a, b) => a.tanggal.localeCompare(b.tanggal))
      .slice(0, 3);

    const upEl = document.getElementById("upcomingPostList");
    if (nextPosts.length === 0) {
      upEl.innerHTML = `<div class="card empty-state">🎉 Semua jadwal konten sudah Published!</div>`;
    } else {
      upEl.innerHTML = nextPosts.map((p) => renderPostCardHtml(p)).join("");
    }

    // Story Today
    const st = state.stories[dayName];
    document.getElementById("storyTodayCard").innerHTML = st
      ? `<div class="item-top"><span class="pill pill-purple">Story ${dayName}</span><span class="pill pill-blue">${esc(st.stiker)}</span></div>
         <div style="font-weight:800;font-size:14px;margin:4px 0;">${esc(st.tema)}</div>
         <div style="font-size:12px;color:var(--muted);">${esc(st.contoh)}</div>`
      : `<div class="empty-state">Tidak ada jadwal story hari ini.</div>`;
  }

  function renderPostCardHtml(p) {
    const isDone = p.status === "Published";
    const isMomen = p.momen && p.momen !== "Reguler";
    const statuses = ["Ide", "Scripting", "Desain/Edit", "Siap Tayang", "Published"];
    const opts = statuses.map((s) => `<option value="${s}" ${p.status === s ? "selected" : ""}>${s}</option>`).join("");

    return `
      <div class="item-card ${isDone ? "done" : ""}">
        <div class="item-top">
          <div>
            <span class="item-id">${esc(p.id)}</span>
            <span class="item-date"> • ${formatIndoDate(p.tanggal)}</span>
          </div>
          <div style="display:flex;gap:4px;flex-wrap:wrap;">
            ${funnelBadge(p.funnel)}
            <span class="pill pill-muted">${esc(p.format)}</span>
          </div>
        </div>
        ${isMomen ? `<div style="margin-bottom:4px;"><span class="pill pill-purple">⭐ ${esc(p.momen)}</span></div>` : ""}
        <div class="item-hook">${esc(p.hook)}</div>
        <div class="item-cta">🎯 CTA: ${esc(p.cta)}</div>
        <div class="item-footer">
          <select class="status-select" data-post-status="${esc(p.id)}">${opts}</select>
          <button class="btn btn-sm" data-ping-post="${esc(p.id)}">📲 Ingatkan Grup</button>
        </div>
      </div>`;
  }

  function renderContentList() {
    const q = searchQuery.toLowerCase();
    const list = state.content.filter((p) => {
      if (currentMonthFilter === "MOMEN" && (!p.momen || p.momen === "Reguler")) return false;
      else if (currentMonthFilter === "PENDING" && p.status === "Published") return false;
      else if (["Des 2026", "Jan 2027", "Feb 2027", "Mar 2027"].includes(currentMonthFilter) && p.bulan !== currentMonthFilter) return false;

      if (q) {
        const hay = `${p.id} ${p.hook} ${p.momen} ${p.pilar} ${p.cta} ${p.tanggal}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    }).sort((a, b) => a.tanggal.localeCompare(b.tanggal));

    const el = document.getElementById("contentList");
    if (list.length === 0) {
      el.innerHTML = `<div class="card empty-state">Tidak ada konten yang cocok dengan filter.</div>`;
      return;
    }
    el.innerHTML = list.map((p) => renderPostCardHtml(p)).join("");
  }

  function renderChecklist() {
    const list = state.checklist.filter((c) => {
      if (currentChkFilter === "BELUM") return c.status !== "Selesai";
      if (currentChkFilter === "SELESAI") return c.status === "Selesai";
      if (currentChkFilter === "WAJIB") return c.prioritas === "Wajib";
      return true;
    });

    const el = document.getElementById("checklistContainer");
    if (list.length === 0) {
      el.innerHTML = `<div class="card empty-state">Semua tugas pada filter ini sudah selesai!</div>`;
      return;
    }
    el.innerHTML = list.map((c) => {
      const done = c.status === "Selesai";
      const prioCls = c.prioritas === "Wajib" ? "pill-green" : c.prioritas === "Penting" ? "pill-amber" : "pill-blue";
      return `
        <div class="chk-item ${done ? "done" : ""}">
          <button class="chk-box ${done ? "checked" : ""}" data-toggle-chk="${c.no}">${done ? "✓" : ""}</button>
          <div style="flex:1;">
            <div class="chk-title">#${c.no} ${esc(c.tugas)}</div>
            <div class="chk-detail">${esc(c.detail)}</div>
            <div class="chk-tags">
              <span class="pill ${prioCls}">${esc(c.prioritas)}</span>
              <span class="pill pill-purple">${esc(c.kategori)}</span>
              <span class="pill pill-muted">📅 ${c.tanggal}</span>
            </div>
          </div>
        </div>`;
    }).join("");
  }

  function renderTarget() {
    // Weekly Summary
    let totNet = 0, totRev = 0, totLeads = 0, totSales = 0;
    const weeklyHtml = state.weekly.map((w, idx) => {
      const net = w.folAwal > 0 && w.folAkhir > 0 ? w.folAkhir - w.folAwal : 0;
      const saveRate = w.reach > 0 ? (w.saves / w.reach) * 100 : 0;
      const convRate = w.leads > 0 ? (w.sales / w.leads) * 100 : 0;
      totNet += net;
      totRev += Number(w.revenue || 0);
      totLeads += Number(w.leads || 0);
      totSales += Number(w.sales || 0);

      let statusText = "Belum Diisi";
      let statusCls = "pill-muted";
      if (w.reach > 0) {
        if (saveRate >= 2.0 && net >= 150) { statusText = "On Track"; statusCls = "pill-green"; }
        else if (saveRate < 1.5) { statusText = "Perbaiki Hook/Isi"; statusCls = "pill-red"; }
        else { statusText = "Optimasi Funnel"; statusCls = "pill-amber"; }
      }

      return `
        <div class="week-card">
          <div class="item-top">
            <div>
              <span class="item-id">${esc(w.id)}</span>
              <span class="item-date"> • ${esc(w.periode)}</span>
            </div>
            <span class="pill ${statusCls}">${statusText}</span>
          </div>
          <div style="font-size:12px;color:#C4B5FD;margin-bottom:6px;">⭐ ${esc(w.momen)}</div>
          <div class="week-metrics">
            <div class="wm-box"><div class="wm-lbl">Net Growth</div><div class="wm-val">${net >= 0 ? "+" : ""}${formatNum(net)}</div></div>
            <div class="wm-box"><div class="wm-lbl">Save Rate</div><div class="wm-val">${saveRate.toFixed(1)}%</div></div>
            <div class="wm-box"><div class="wm-lbl">Leads / Sales</div><div class="wm-val">${w.leads} / ${w.sales}</div></div>
          </div>
          <div class="item-footer" style="margin-top:8px;">
            <span style="font-size:12px;font-weight:700;color:#6EE7B7;">${formatRp(w.revenue)} (${convRate.toFixed(1)}%)</span>
            <button class="btn btn-sm" data-edit-week="${idx}">✏️ Input Data</button>
          </div>
        </div>`;
    }).join("");

    document.getElementById("totNetFol").textContent = (totNet >= 0 ? "+" : "") + formatNum(totNet);
    document.getElementById("totRev").textContent = formatRp(totRev);
    document.getElementById("totLeadsSales").textContent = `${formatNum(totLeads)} Leads • ${formatNum(totSales)} Sales`;
    document.getElementById("weeklyList").innerHTML = weeklyHtml;

    // Roadmap 12 Bulan
    let rmRev = 0, rmLeads = 0, rmSales = 0;
    const rmHtml = state.roadmap.map((r) => {
      const rev = r.sales * r.aov;
      rmRev += rev;
      rmLeads += r.leads;
      rmSales += r.sales;
      return `
        <div class="item-card">
          <div class="item-top">
            <span class="item-id">${esc(r.bulan)} • ${esc(r.fase)}</span>
            <span class="pill pill-green">${formatRp(rev)}</span>
          </div>
          <div style="font-size:13px;font-weight:700;margin:4px 0;">${esc(r.produk)}</div>
          <div class="item-meta">⭐ Momen: ${esc(r.momen)}</div>
          <div class="week-metrics">
            <div class="wm-box"><div class="wm-lbl">Follower</div><div class="wm-val">${formatNum(r.cumFol)}</div></div>
            <div class="wm-box"><div class="wm-lbl">Leads</div><div class="wm-val">+${formatNum(r.leads)}</div></div>
            <div class="wm-box"><div class="wm-lbl">Target Sales</div><div class="wm-val">${r.sales} unit</div></div>
          </div>
        </div>`;
    }).join("");

    document.getElementById("rmTotRev").textContent = formatRp(rmRev);
    document.getElementById("rmTotMeta").textContent = `Target 95.009 Followers • ${formatNum(rmLeads)} Leads • ${formatNum(rmSales)} Unit Sales`;
    document.getElementById("roadmapList").innerHTML = rmHtml;
  }

  function renderSettings() {
    document.getElementById("setMorningTime").value = state.settings.morningTime || "08:00";
    document.getElementById("setH1Time").value = state.settings.h1Time || "17:30";
    document.getElementById("setUploadTime").value = state.settings.uploadTime || "18:30";
    document.getElementById("setPartnerName").value = state.settings.partnerName || "";
    document.getElementById("setTgToken").value = state.settings.telegramToken || "";
    document.getElementById("setTgChatId").value = state.settings.telegramChatId || "";
    document.getElementById("setScriptUrl").value = state.settings.appsScriptUrl || "";
  }

  function renderAll() {
    renderCountdown();
    renderToday();
    renderContentList();
    renderChecklist();
    renderTarget();
    renderSettings();
  }

  // ==================== EVENT LISTENERS ====================
  function bindEvents() {
    // Bottom Navigation
    document.querySelectorAll(".nav-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const tab = btn.dataset.tab;
        document.querySelectorAll(".nav-btn").forEach((b) => b.classList.toggle("active", b === btn));
        document.querySelectorAll(".tab-panel").forEach((p) => p.classList.toggle("active", p.id === "tab-" + tab));
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    });

    // Month filters
    document.querySelectorAll("#monthFilters .chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        currentMonthFilter = chip.dataset.month;
        document.querySelectorAll("#monthFilters .chip").forEach((c) => c.classList.toggle("active", c === chip));
        renderContentList();
      });
    });

    // Checklist filters
    document.querySelectorAll("#chkFilters .chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        currentChkFilter = chip.dataset.chk;
        document.querySelectorAll("#chkFilters .chip").forEach((c) => c.classList.toggle("active", c === chip));
        renderChecklist();
      });
    });

    // Target sub-tabs
    document.querySelectorAll("#targetSubTabs .chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        document.querySelectorAll("#targetSubTabs .chip").forEach((c) => c.classList.toggle("active", c === chip));
        const sub = chip.dataset.sub;
        document.getElementById("weeklySection").style.display = sub === "weekly" ? "block" : "none";
        document.getElementById("roadmapSection").style.display = sub === "roadmap" ? "block" : "none";
      });
    });

    // Search
    document.getElementById("searchPost").addEventListener("input", (e) => {
      searchQuery = e.target.value;
      renderContentList();
    });

    // Delegated clicks (Checklist toggle, Ping Telegram, Edit Week)
    document.body.addEventListener("click", async (e) => {
      const chkBtn = e.target.closest("[data-toggle-chk]");
      if (chkBtn) {
        const no = Number(chkBtn.dataset.toggleChk);
        const item = state.checklist.find((c) => Number(c.no) === no);
        if (item) {
          item.status = item.status === "Selesai" ? "Belum" : "Selesai";
          item._ts = Date.now();
          saveState(true);
          renderAll();
          showToast(item.status === "Selesai" ? `✅ Tugas #${no} selesai!` : `↩️ Tugas #${no} dibuka lagi.`);
        }
        return;
      }

      const pingBtn = e.target.closest("[data-ping-post]");
      if (pingBtn) {
        const id = pingBtn.dataset.pingPost;
        const p = state.content.find((x) => x.id === id);
        if (!p) return;
        const msg = `🔔 <b>PENGINGAT KONTEN ${esc(p.id)}</b>\n`
          + `📅 Jadwal: <b>${formatIndoDate(p.tanggal)} • ${state.settings.uploadTime} WIB</b>\n`
          + `🎬 Format: ${esc(p.format)} (${esc(p.funnel)})\n`
          + `📌 Status saat ini: <b>${esc(p.status)}</b>\n`
          + `💬 Hook: <i>"${esc(p.hook)}"</i>\n`
          + `🎯 CTA: <code>${esc(p.cta)}</code>`;
        try {
          await sendTelegramMessage(msg);
          showToast(`📲 Reminder ${id} terkirim ke Grup Telegram!`);
        } catch (err) {
          showToast("⚠️ " + err.message);
        }
        return;
      }

      const editWk = e.target.closest("[data-edit-week]");
      if (editWk) {
        const idx = Number(editWk.dataset.editWeek);
        const w = state.weekly[idx];
        document.getElementById("editWeekIdx").value = idx;
        document.getElementById("modalWeeklyTitle").textContent = `Evaluasi ${w.id} (${w.periode})`;
        document.getElementById("ewFolAwal").value = w.folAwal || "";
        document.getElementById("ewFolAkhir").value = w.folAkhir || "";
        document.getElementById("ewReach").value = w.reach || "";
        document.getElementById("ewSaves").value = w.saves || "";
        document.getElementById("ewVisits").value = w.visits || "";
        document.getElementById("ewLeads").value = w.leads || "";
        document.getElementById("ewSales").value = w.sales || "";
        document.getElementById("ewRev").value = w.revenue || "";
        document.getElementById("modalWeekly").classList.add("open");
        return;
      }

      const closeBtn = e.target.closest("[data-close]");
      if (closeBtn) {
        document.getElementById(closeBtn.dataset.close).classList.remove("open");
      }
    });

    // Delegated status change on content select
    document.body.addEventListener("change", (e) => {
      const sel = e.target.closest("[data-post-status]");
      if (sel) {
        const id = sel.dataset.postStatus;
        const p = state.content.find((x) => x.id === id);
        if (p) {
          p.status = sel.value;
          p._ts = Date.now();
          saveState(true);
          renderAll();
          showToast(`Status ${id} -> ${p.status}`);
        }
      }
    });

    // Topbar & Quick Actions
    document.getElementById("btnNotifyTop").addEventListener("click", () => {
      requestAndNotify("🔔 Notifikasi Aktif!", "Pengingat jadwal upload & deadline @crazypreneur_ sudah siap di HP ini.");
    });
    document.getElementById("btnEnableBrowserNotif").addEventListener("click", () => {
      requestAndNotify("🔔 Tes Notifikasi @crazypreneur_", "Mantap! Alarm jadwal konten akan muncul di layar HP Android kamu.");
    });
    document.getElementById("btnSyncTop").addEventListener("click", () => pullFromSheets(false));
    document.getElementById("btnPullSync").addEventListener("click", () => pullFromSheets(false));
    document.getElementById("btnPushSync").addEventListener("click", () => pushToSheets(false));
    document.getElementById("btnExportIcs").addEventListener("click", exportIcsCalendar);
    document.getElementById("btnExportIcsQuick").addEventListener("click", exportIcsCalendar);

    document.getElementById("btnSendBriefing").addEventListener("click", async () => {
      try {
        await sendTelegramMessage(buildBriefingHtml());
        showToast("📲 Briefing berhasil dikirim ke Grup Telegram!");
      } catch (err) {
        showToast("⚠️ " + err.message);
      }
    });

    document.getElementById("btnSaveSettings").addEventListener("click", () => {
      state.settings.morningTime = document.getElementById("setMorningTime").value || "08:00";
      state.settings.h1Time = document.getElementById("setH1Time").value || "17:30";
      state.settings.uploadTime = document.getElementById("setUploadTime").value || "18:30";
      state.settings.partnerName = document.getElementById("setPartnerName").value.trim() || "Partner";
      state.settings.telegramToken = document.getElementById("setTgToken").value.trim();
      state.settings.telegramChatId = document.getElementById("setTgChatId").value.trim();
      state.settings.appsScriptUrl = document.getElementById("setScriptUrl").value.trim();
      saveState(false);
      renderAll();
      showToast("💾 Pengaturan disimpan!");
      if (state.settings.appsScriptUrl) pullFromSheets(true);
    });

    document.getElementById("btnTestTelegram").addEventListener("click", async () => {
      document.getElementById("btnSaveSettings").click();
      try {
        await sendTelegramMessage("🚀 <b>Tes Koneksi Berhasil!</b>\nAplikasi HP <b>Crazypreneur Hub</b> sudah terhubung ke Grup Telegram berdua 💪");
        showToast("✅ Pesan tes terkirim ke Grup Telegram!");
      } catch (err) {
        showToast("❌ Gagal: " + err.message);
      }
    });

    // Modals: Add Post
    document.getElementById("btnAddPost").addEventListener("click", () => {
      const nextNum = state.content.length + 1;
      document.getElementById("newPostId").value = "CP-" + String(nextNum).padStart(3, "0");
      document.getElementById("newPostDate").value = todayIso();
      document.getElementById("newPostHook").value = "";
      document.getElementById("newPostCta").value = "";
      document.getElementById("modalPost").classList.add("open");
    });

    document.getElementById("saveNewPost").addEventListener("click", () => {
      const id = document.getElementById("newPostId").value.trim();
      const tanggal = document.getElementById("newPostDate").value;
      const hook = document.getElementById("newPostHook").value.trim();
      if (!id || !tanggal || !hook) {
        showToast("Isi ID, Tanggal, dan Hook dulu ya.");
        return;
      }
      const d = parseIsoDate(tanggal);
      const bulan = `${INDO_MONTHS[d.getMonth()]} ${d.getFullYear()}`;
      state.content.push({
        id,
        tanggal,
        bulan,
        momen: document.getElementById("newPostMomen").value.trim() || "Reguler",
        pilar: document.getElementById("newPostPilar").value,
        funnel: document.getElementById("newPostFunnel").value,
        format: document.getElementById("newPostFormat").value,
        hook,
        cta: document.getElementById("newPostCta").value.trim() || "Save & Follow @crazypreneur_",
        status: "Ide",
        _ts: Date.now()
      });
      saveState(true);
      renderAll();
      document.getElementById("modalPost").classList.remove("open");
      showToast(`✅ Konten ${id} ditambahkan!`);
    });

    // Modals: Add Checklist
    document.getElementById("btnAddChecklist").addEventListener("click", () => {
      document.getElementById("newChkTitle").value = "";
      document.getElementById("newChkDetail").value = "";
      document.getElementById("newChkDate").value = todayIso();
      document.getElementById("modalChecklist").classList.add("open");
    });

    document.getElementById("saveNewChk").addEventListener("click", () => {
      const tugas = document.getElementById("newChkTitle").value.trim();
      if (!tugas) {
        showToast("Nama tugas wajib diisi.");
        return;
      }
      const nextNo = state.checklist.reduce((m, c) => Math.max(m, Number(c.no) || 0), 0) + 1;
      state.checklist.push({
        no: nextNo,
        kategori: document.getElementById("newChkCat").value.trim() || "Umum",
        tugas,
        prioritas: document.getElementById("newChkPrio").value,
        tanggal: document.getElementById("newChkDate").value || todayIso(),
        status: "Belum",
        detail: document.getElementById("newChkDetail").value.trim(),
        _ts: Date.now()
      });
      saveState(true);
      renderAll();
      document.getElementById("modalChecklist").classList.remove("open");
      showToast(`✅ Tugas #${nextNo} ditambahkan!`);
    });

    // Save Weekly Edit
    document.getElementById("saveWeeklyEdit").addEventListener("click", () => {
      const idx = Number(document.getElementById("editWeekIdx").value);
      const w = state.weekly[idx];
      if (!w) return;
      w.folAwal = Number(document.getElementById("ewFolAwal").value || 0);
      w.folAkhir = Number(document.getElementById("ewFolAkhir").value || 0);
      w.reach = Number(document.getElementById("ewReach").value || 0);
      w.saves = Number(document.getElementById("ewSaves").value || 0);
      w.visits = Number(document.getElementById("ewVisits").value || 0);
      w.leads = Number(document.getElementById("ewLeads").value || 0);
      w.sales = Number(document.getElementById("ewSales").value || 0);
      w.revenue = Number(document.getElementById("ewRev").value || 0);
      if (state.weekly[idx + 1] && w.folAkhir > 0 && !state.weekly[idx + 1].folAwal) {
        state.weekly[idx + 1].folAwal = w.folAkhir;
      }
      saveState(true);
      renderAll();
      document.getElementById("modalWeekly").classList.remove("open");
      showToast(`📊 Data ${w.id} berhasil disimpan!`);
    });

    // Backup & Reset
    document.getElementById("btnCheckUpdate").addEventListener("click", () => checkForAppUpdate(true));

    document.getElementById("btnExportJson").addEventListener("click", () => {
      const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `crazypreneur-backup-${todayIso()}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      showToast("📤 Backup JSON diunduh!");
    });

    document.getElementById("btnResetData").addEventListener("click", () => {
      if (confirm("Reset semua progres lokal ke data default awal?")) {
        localStorage.removeItem(STORAGE_KEY);
        state = deepClone(window.CP_DEFAULT_DATA);
        renderAll();
        showToast("♻️ Data direset ke default.");
      }
    });
  }

  // ==================== AUTO-UPDATE ENGINE (DESKTOP -> SEMUA HP) ====================
  let swRegistration = null;
  let reloadingForUpdate = false;

  async function applyAppUpdate(remoteVersion, remoteStamp) {
    if (reloadingForUpdate) return;
    reloadingForUpdate = true;
    showToast(`✨ Update v${remoteVersion} ditemukan! Memperbarui aplikasi...`);
    try {
      localStorage.setItem(VERSION_KEY, remoteStamp);
      if ("caches" in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
      if (swRegistration) {
        await swRegistration.update().catch(() => {});
        if (swRegistration.waiting) {
          swRegistration.waiting.postMessage({ type: "SKIP_WAITING" });
        }
      }
    } catch (e) {}
    setTimeout(() => {
      window.location.reload();
    }, 1100);
  }

  async function checkForAppUpdate(manual) {
    const lbl = document.getElementById("appVersionLabel");
    const note = document.getElementById("appVersionNote");
    if (lbl) lbl.textContent = `Versi: v${APP_VERSION}`;

    if (location.protocol !== "https:" && location.hostname !== "localhost") {
      if (manual) showToast("Auto-update aktif saat dibuka lewat link HTTPS (Netlify).");
      return;
    }

    try {
      const res = await fetch("./version.json?_t=" + Date.now(), { cache: "no-store" });
      if (!res.ok) throw new Error("Gagal cek versi");
      const info = await res.json();
      const remoteVersion = String(info.version || APP_VERSION);
      const remoteStamp = `${remoteVersion}@${info.buildTime || ""}`;
      const localStamp = localStorage.getItem(VERSION_KEY);

      if (note && info.notes) {
        note.textContent = `v${remoteVersion} • ${info.notes}`;
      }

      if (!localStamp) {
        localStorage.setItem(VERSION_KEY, remoteStamp);
        if (manual) showToast(`✅ Aplikasi sudah versi terbaru (v${remoteVersion}).`);
        return;
      }

      if (localStamp !== remoteStamp || remoteVersion !== APP_VERSION) {
        await applyAppUpdate(remoteVersion, remoteStamp);
      } else if (manual) {
        if (swRegistration) await swRegistration.update().catch(() => {});
        showToast(`✅ Aplikasi sudah versi terbaru (v${remoteVersion}).`);
      }
    } catch (e) {
      if (manual) showToast("⚠️ Tidak bisa memeriksa update (cek koneksi internet).");
    }
  }

  // ==================== INIT ====================
  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
    navigator.serviceWorker.register("./sw.js").then((reg) => {
      swRegistration = reg;
      reg.update().catch(() => {});
      reg.addEventListener("updatefound", () => {
        const nw = reg.installing;
        if (!nw) return;
        nw.addEventListener("statechange", () => {
          if (nw.state === "installed" && navigator.serviceWorker.controller) {
            nw.postMessage({ type: "SKIP_WAITING" });
          }
        });
      });
    }).catch(() => {});

    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (!reloadingForUpdate) {
        reloadingForUpdate = true;
        window.location.reload();
      }
    });
  }

  bindEvents();
  renderAll();
  setInterval(renderCountdown, 1000);
  setInterval(checkScheduledAlarms, 30000);

  // Cek update aplikasi otomatis saat dibuka, kembali ke layar, & tiap 60 detik
  checkForAppUpdate(false);
  setInterval(() => {
    if (!document.hidden) checkForAppUpdate(false);
  }, 60000);

  // Auto-Sync data saat app dibuka, kembali ke layar, dan tiap 20 detik
  if ((state.settings.appsScriptUrl || "").trim()) {
    pullFromSheets(true);
  }
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) {
      checkForAppUpdate(false);
      if ((state.settings.appsScriptUrl || "").trim()) {
        pullFromSheets(true);
      }
    }
  });
  setInterval(() => {
    if (!document.hidden && (state.settings.appsScriptUrl || "").trim()) {
      pullFromSheets(true);
    }
  }, 10000);
})();
