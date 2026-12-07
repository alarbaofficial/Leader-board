export default async function handler(req, res) {
  // GANTI dengan ID Spreadsheet Google Sheets Anda (di antara /d/ dan /edit)
  const SPREADSHEET_ID = "AKfycbzVjvSebnnUyWhUCZp87000RstBGPESZa5DuuxHuiijBOr_BgL_OuBpXuZNW_d43Gk3";
  const SHEET_NAME = "Leader board"; // Sesuaikan dengan nama tab bawah di Google Sheets Anda

  // Opsional: URL Apps Script khusus untuk menyimpan (POST) dari halaman admin
  const GAS_POST_URL = "https://script.google.com/macros/s/AKfycbzVjvSebnnUyWhUCZp87000RstBGPESZa5DuuxHuiijBOr_BgL_OuBpXuZNW_d43Gk3/exec";

  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");

  if (req.method === "OPTIONS") return res.status(200).end();

  try {
    if (req.method === "POST") {
      const payload = typeof req.body === "string" ? req.body : JSON.stringify(req.body || {});
      const postRes = await fetch(GAS_POST_URL, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: payload,
        redirect: "follow",
      });
      const text = await postRes.text();
      return res.status(200).send(text);
    }

    // Baca data langsung dari Google Sheets publik (100% bebas login Google)
    const gvizUrl = `https://docs.google.com/spreadsheets/d/${SPREADSHEET_ID}/gviz/tq?tqx=out:json&sheet=${encodeURIComponent(SHEET_NAME)}&t=${Date.now()}`;
    const response = await fetch(gvizUrl);
    const rawText = await response.text();

    if (rawText.trim().startsWith("<")) {
      return res.status(403).json({
        status: "error",
        message: "File Google Sheets belum disetel ke 'Siapa saja yang memiliki link (Anyone with the link)'.",
      });
    }

    // Ekstrak JSON dari pembungkus google.visualization.Query.setResponse(...)
    const jsonString = rawText.substring(rawText.indexOf("{"), rawText.lastIndexOf("}") + 1);
    const gvizData = JSON.parse(jsonString);
    const rows = gvizData.table?.rows || [];

    const players = rows
      .map((row, idx) => {
        const c = row.c || [];
        const id = c[0]?.v ? String(c[0].v).trim() : `P${idx + 1}`;
        const name = c[1]?.v ? String(c[1].v).trim() : "";
        const avatar = c[2]?.v ? String(c[2].v).trim() : "🐱";
        const score = c[3]?.v !== null && c[3]?.v !== undefined ? Number(c[3].v) : 0;
        const title = c[4]?.v ? String(c[4].v).trim() : "Petualang 6B";

        if (!name || name.toLowerCase() === "name" || name.toLowerCase() === "nama") return null;
        return { id, name, avatar, score, title };
      })
      .filter(Boolean);

    return res.status(200).json({
      status: "success",
      settings: {
        board_title: "KLASEMEN PETUALANG KELAS 6B",
        last_commentary: "Arena siap! Perebutan takhta Top 7 dimulai!",
        admin_pin: "enambe",
      },
      players,
    });
  } catch (err) {
    return res.status(500).json({
      status: "error",
      message: err.message || "Gagal membaca Google Sheets",
    });
  }
}
