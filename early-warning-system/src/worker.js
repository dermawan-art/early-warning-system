// Worker Early Warning System: halaman dari public/ dan API data di D1
const HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
};
const ACT_KEYS = ["temuan", "segera", "rencana", "pic", "target", "status", "bukti"];

const json = (data, status = 200) =>
  Response.json(data, { status, headers: { ...HEADERS, "Cache-Control": "no-store" } });

async function sandiBenar(request, env) {
  const kirim = (request.headers.get("Authorization") || "").replace(/^Bearer /, "");
  const hash = (s) => crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  // header hanya boleh ASCII, jadi sandi dikirim dalam bentuk ter-encode
  const [a, b] = await Promise.all([hash(kirim), hash(encodeURIComponent(env.APP_PASSWORD))]);
  return crypto.subtle.timingSafeEqual(a, b);
}

let tabelSiap = false;
async function siapkanTabel(db) {
  if (tabelSiap) return;
  await db.prepare(
    `CREATE TABLE IF NOT EXISTS log (
       id INTEGER PRIMARY KEY AUTOINCREMENT,
       k TEXT NOT NULL,
       row TEXT NOT NULL,
       act TEXT NOT NULL DEFAULT '{}',
       dibuat TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
     )`
  ).run();
  tabelSiap = true;
}

const teks = (v) => typeof v === "string" && v.length <= 2000;
const objek = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

const keEntri = (r) => {
  const row = JSON.parse(r.row);
  row[0] = "IH-" + String(r.id).padStart(4, "0"); // nomor ditentukan database
  return { id: r.id, k: r.k, row, act: JSON.parse(r.act) };
};

function bersihkanAct(act) {
  if (!objek(act)) return null;
  const hasil = {};
  for (const key of ACT_KEYS) {
    if (act[key] === undefined) continue;
    if (!teks(act[key])) return null;
    hasil[key] = act[key];
  }
  return hasil;
}

async function api(request, env, path) {
  if (!env.APP_PASSWORD) return json({ error: "Secret APP_PASSWORD belum diisi di Cloudflare." }, 500);
  if (!env.DB) return json({ error: "Database D1 belum terhubung." }, 500);
  if (!(await sandiBenar(request, env))) return json({ error: "Kata sandi salah." }, 401);
  await siapkanTabel(env.DB);

  const m = path.match(/^\/api\/log(?:\/(\d+))?$/);
  if (!m) return json({ error: "Tidak ditemukan." }, 404);
  const id = m[1] ? Number(m[1]) : null;
  const method = request.method;

  if (method === "GET" && id === null) {
    const { results } = await env.DB.prepare("SELECT id, k, row, act FROM log ORDER BY id").all();
    return json(results.map(keEntri));
  }

  if (method === "DELETE" && id !== null) {
    await env.DB.prepare("DELETE FROM log WHERE id = ?").bind(id).run();
    return json({ ok: true });
  }

  let body;
  try { body = await request.json(); } catch { return json({ error: "Data tidak valid." }, 400); }
  if (!objek(body)) return json({ error: "Data tidak valid." }, 400);

  if (method === "POST" && id === null) {
    const { k, row } = body;
    const act = bersihkanAct(body.act || {});
    if (!["green", "yellow", "red"].includes(k) || !Array.isArray(row) || row.length !== 16 || !row.every(teks) || !act) {
      return json({ error: "Data tidak valid." }, 400);
    }
    const baru = await env.DB.prepare("INSERT INTO log (k, row, act) VALUES (?, ?, ?) RETURNING id, k, row, act")
      .bind(k, JSON.stringify(row), JSON.stringify(act))
      .first();
    return json(keEntri(baru), 201);
  }

  if (method === "PATCH" && id !== null) {
    const act = bersihkanAct(body.act);
    if (!act) return json({ error: "Data tidak valid." }, 400);
    // hanya kolom yang dikirim yang diubah, kolom lain tetap
    const r = await env.DB.prepare("UPDATE log SET act = json_patch(act, ?) WHERE id = ?")
      .bind(JSON.stringify(act), id)
      .run();
    return r.meta.changes ? json({ ok: true }) : json({ error: "Data sudah dihapus." }, 404);
  }

  return json({ error: "Method Not Allowed" }, 405);
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname.startsWith("/api/")) {
      try {
        return await api(request, env, pathname);
      } catch (e) {
        console.error(e);
        return json({ error: "Kesalahan server." }, 500);
      }
    }
    const asset = await env.ASSETS.fetch(request);
    const response = new Response(asset.body, asset);
    for (const [k, v] of Object.entries(HEADERS)) response.headers.set(k, v);
    return response;
  },
};
