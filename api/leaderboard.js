export default async function handler(req, res) {
  const GAS_URL =
    "https://script.google.com/macros/s/AKfycbzVjvSebnnUyWhUCZp87000RstBGPESZa5DuuxHuiijBOr_BgL_OuBpXuZNW_d43Gk3/exec";

  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  try {
    if (req.method === "POST") {
      const payload = typeof req.body === "string" ? req.body : JSON.stringify(req.body || {});
      const postRes = await fetch(GAS_URL, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: payload,
        redirect: "follow",
      });
      const text = await postRes.text();
      return res.status(200).send(text);
    }

    const getRes = await fetch(`${GAS_URL}?t=${Date.now()}`, {
      method: "GET",
      redirect: "follow",
    });
    const rawText = await getRes.text();

    // Deteksi jika Google Apps Script mengembalikan halaman HTML Login
    if (rawText.trim().startsWith("<")) {
      return res.status(403).json({
        status: "error",
        code: "GAS_LOGIN_REQUIRED",
        message: "URL Google Apps Script masih meminta login Google. Pastikan deployed dengan akun @gmail.com pribadi dan Who has access: Anyone.",
      });
    }

    const jsonData = JSON.parse(rawText);
    return res.status(200).json(jsonData);
  } catch (err) {
    return res.status(500).json({
      status: "error",
      message: err.message || "Gagal mengambil data dari Google Apps Script",
    });
  }
}
