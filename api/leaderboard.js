export default async function handler(req, res) {
  // 1. WAJIB GANTI dengan ID Spreadsheet Google Sheets Anda (teks di antara /d/ dan /edit)
  const SPREADSHEET_ID = "AKfycbzVjvSebnnUyWhUCZp87000RstBGPESZa5DuuxHuiijBOr_BgL_OuBpXuZNW_d43Gk3";

  // 2. Sesuaikan nama tab di Google Sheets Anda (default: "Players" dan "Settings")
  const PLAYERS_SHEET = "Players";
  const SETTINGS_SHEET = "Settings";

  // 3. URL Web App Google Apps Script khusus untuk menyimpan perubahan (POST) dari admin.html
  const GAS_POST_URL =
    "https://script.google.com/macros/s/AKfycbzVjvSebnnUyWhUCZp87000RstBGPESZa5DuuxHuiijBOr_BgL_OuBpXuZNW_d43Gk3/exec";

  // Header CORS & Anti-Cache agar seluruh perangkat selalu mendapat data terbaru
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  // Validasi awal agar mudah mendeteksi jika ID Spreadsheet belum diisi
  if (!SPREADSHEET_ID || SPREADSHEET_ID === "AKfycbzVjvSebnnUyWhUCZp87000RstBGPESZa5DuuxHuiijBOr_BgL_OuBpXuZNW_d43Gk3") {
    return res.status(400).json({
      status: "error",
      message: "SPREADSHEET_ID di file api/leaderboard.js belum diisi dengan ID Google Sheets Anda.",
    });
  }

  // Fungsi pembantu untuk membaca tab Google Sheets publik via endpoint gviz (100% bebas login Google)
  async function fetchPublicSheet(sheetName) {
    const url = `https://docs.google.com/spreadsheets/d/${SPREADSHEET_ID}/gviz/tq?tqx=out:json&sheet=${encodeURIComponent(
      sheetName
    )}&t=${Date.now()}`;

    const response = await fetch(url, { method: "GET" });
    const rawText = await response.text();

    // Jika Google mengembalikan halaman HTML, artinya akses berbagi file masih Restricted
    if (rawText.trim().startsWith("<")) {
      throw new Error(
        "File Google Sheets masih terkunci. Buka Google Sheets -> Bagikan -> ubah Akses umum ke 'Siapa saja yang memiliki link (Viewer)'."
      );
    }

    const startIdx = rawText.indexOf("{");
    const endIdx = rawText.lastIndexOf("}");
    if (startIdx === -1 || endIdx === -1) {
      throw new Error(`Format respons Google Sheets untuk tab '${sheetName}' tidak dikenali.`);
    }

    const parsed = JSON.parse(rawText.substring(startIdx, endIdx + 1));
    if (parsed.status === "error") {
      const reason = parsed.errors?.[0]?.detailed_message || parsed.errors?.[0]?.message || "Tab tidak ditemukan";
      throw new Error(`Google Sheets (${sheetName}): ${reason}`);
    }

    return parsed.table?.rows || [];
  }

  try {
    // =========================================================================
    // JALUR POST: Menyimpan perubahan poin / profil / pengumuman dari admin.html
    // =========================================================================
    if (req.method === "POST") {
      const payload = typeof req.body === "string" ? req.body : JSON.stringify(req.body || {});

      const postRes = await fetch(GAS_POST_URL, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: payload,
        redirect: "follow",
      });

      const responseText = await postRes.text();

      // Google Apps Script sering merespons HTML redirect setelah sukses menulis ke Sheet
      if (responseText.trim().startsWith("<")) {
        return res.status(200).json({
          status: "success",
          message: "Perintah telah diteruskan ke Google Sheets.",
        });
      }

      try {
        return res.status(200).json(JSON.parse(responseText));
      } catch {
        return res.status(200).json({ status: "success", raw: responseText });
      }
    }

    // =========================================================================
    // JALUR GET: Membaca data klasemen untuk semua perangkat (tanpa login Google)
    // =========================================================================
    const [playerRows, settingRows] = await Promise.all([
      fetchPublicSheet(PLAYERS_SHEET),
      fetchPublicSheet(SETTINGS_SHEET).catch(() => []), // Opsional jika tab Settings belum ada
    ]);

    // Default pengaturan arena
    const settings = {
      board_title: "KLASEMEN PETUALANG KELAS 6B",
      last_commentary: "Arena siap! Perebutan takhta Top 7 dimulai!",
      admin_pin: "enambe",
    };

    // Baca pasangan key-value dari tab Settings (Kolom A = key, Kolom B = value)
    settingRows.forEach((row) => {
      const c = row.c || [];
      const key = c[0]?.v !== null && c[0]?.v !== undefined ? String(c[0].v).trim() : "";
      const val = c[1]?.v !== null && c[1]?.v !== undefined ? String(c[1].v).trim() : "";
      if (key && key.toLowerCase() !== "key" && val) {
        settings[key] = val;
      }
    });

    // Baca daftar siswa dari tab Players (A: id, B: name, C: avatar, D: score, E: title)
    const players = playerRows
      .map((row, idx) => {
        const c = row.c || [];
        const rawId = c[0]?.v !== null && c[0]?.v !== undefined ? String(c[0].v).trim() : "";
        const rawName = c[1]?.v !== null && c[1]?.v !== undefined ? String(c[1].v).trim() : "";
        const rawAvatar = c[2]?.v !== null && c[2]?.v !== undefined ? String(c[2].v).trim() : "🐱";
        const rawScore = c[3]?.v !== null && c[3]?.v !== undefined ? Number(c[3].v) : 0;
        const rawTitle = c[4]?.v !== null && c[4]?.v !== undefined ? String(c[4].v).trim() : "Petualang 6B";

        // Lewati baris kosong atau baris judul header tabel
        if (!rawName) return null;
        const lowerName = rawName.toLowerCase();
        const lowerId = rawId.toLowerCase();
        if (lowerId === "id" || lowerName === "name" || lowerName === "nama" || lowerName === "nama siswa") {
          return null;
        }

        return {
          id: rawId || `P${idx + 1}`,
          name: rawName,
          avatar: rawAvatar || "🐱",
          score: Number.isFinite(rawScore) ? rawScore : 0,
          title: rawTitle || "Petualang 6B",
        };
      })
      .filter(Boolean);

    return res.status(200).json({
      status: "success",
      settings,
      players,
    });
  } catch (err) {
    return res.status(500).json({
      status: "error",
      message: err.message || "Gagal mengambil data klasemen dari Google Sheets.",
    });
  }
}
