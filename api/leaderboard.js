export default async function handler(req, res) {
  const REDIS_URL = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const REDIS_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  const KEY = "klasemen_kelas_6b_data";

  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");

  if (req.method === "OPTIONS") return res.status(200).end();

  if (!REDIS_URL || !REDIS_TOKEN) {
    return res.status(500).json({
      status: "error",
      message: "Database Upstash Redis belum disambungkan di menu Storage Vercel.",
    });
  }

  async function redisCmd(args) {
    const r = await fetch(REDIS_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${REDIS_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(args),
    });
    return r.json();
  }

  const defaultData = {
    status: "success",
    settings: {
      board_title: "KLASEMEN PETUALANG KELAS 6B",
      last_commentary: "Arena siap! Perebutan takhta Top 7 dimulai!",
      admin_pin: "enambe",
    },
    players: [],
  };

  try {
    const currentRes = await redisCmd(["GET", KEY]);
    let state = currentRes.result ? JSON.parse(currentRes.result) : defaultData;

    if (req.method === "GET") {
      return res.status(200).json(state);
    }

    if (req.method === "POST") {
      const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
      const action = body.action;

      if (action === "add_player" && body.player) {
        state.players.push(body.player);
        if (body.commentary) state.settings.last_commentary = body.commentary;
      } else if (action === "update_score") {
        const idx = state.players.findIndex((p) => p.id === body.id);
        if (idx !== -1) state.players[idx].score = Number(body.score) || 0;
        else if (body.player) state.players.push(body.player);
        if (body.commentary) state.settings.last_commentary = body.commentary;
      } else if (action === "update_profile") {
        const idx = state.players.findIndex((p) => p.id === body.id);
        if (idx !== -1) {
          state.players[idx].name = body.name;
          state.players[idx].title = body.title;
          state.players[idx].avatar = body.avatar;
        }
      } else if (action === "delete_player") {
        state.players = state.players.filter((p) => p.id !== body.id);
      } else if (action === "save_settings" && body.settings) {
        state.settings = { ...state.settings, ...body.settings };
      }

      await redisCmd(["SET", KEY, JSON.stringify(state)]);
      return res.status(200).json(state);
    }
  } catch (err) {
    return res.status(500).json({ status: "error", message: err.message });
  }
}
