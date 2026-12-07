// Publicador: corre en GitHub Actions cada 5 minutos.
// Lee la rama `datos` (en ./datos), publica en Instagram y Facebook los reels cuya hora llegó,
// le pasa a Buffer los que también van a TikTok (los primeros 15 de cada día),
// y anota el resultado en datos/log.json. No usa IA.
import { readFile, writeFile } from "node:fs/promises";

const DIR = process.env.DATOS_DIR || "datos";
const V = process.env.GRAPH_VERSION || "v27.0";
const TOKEN = process.env.META_TOKEN;
let IG = null; // se lee de la página de Facebook (instagram_business_account)
const PAGE = process.env.FB_PAGE_ID;
const BUFFER_KEY = process.env.BUFFER_API_KEY;
const TK_CHANNEL = process.env.BUFFER_TIKTOK_CHANNEL;
const TIKTOK_MAX_DIA = 15; // igual que en lib/tipos.ts
const MAX_POR_CORRIDA = 3;
const MAX_INTENTOS = 4;
const TOLERANCIA_ATRASO = 24 * 3600e3; // si el publicador estuvo caído, publica hasta 24 h tarde
const LATIDO = 60 * 60e3; // anota que está vivo como mucho una vez por hora

const leer = async (f, def) => {
  try {
    return JSON.parse(await readFile(`${DIR}/${f}`, "utf8"));
  } catch {
    return def;
  }
};

const estado = await leer("estado.json", { config: {}, reels: [] });
const captions = await leer("captions.json", {});
const log = await leer("log.json", { reels: {} });
log.reels ??= {};
const antes = JSON.stringify(log);
const ahora = Date.now();
const cfg = { facebook: true, tiktok: true, tiktokIA: true, respaldo: "", ...estado.config };

function captionDe(r) {
  if (r.captionManual?.trim()) return r.captionManual;
  if (captions[r.id]?.texto?.trim()) return captions[r.id].texto;
  if (r.captionAuto?.trim()) return r.captionAuto.replaceAll("{PALABRA}", r.palabra || "INFO");
  return (cfg.respaldo || "").replaceAll("{PALABRA}", r.palabra || "INFO");
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function graph(path, params = {}, method = "POST") {
  const body = new URLSearchParams({ ...params, access_token: TOKEN });
  const url = `https://graph.facebook.com/${V}/${path}`;
  const r = method === "GET" ? await fetch(`${url}?${body}`) : await fetch(url, { method, body });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error(j.error?.error_user_msg || j.error?.message || `HTTP ${r.status}`);
  return j;
}

async function rupload(url, buf) {
  const r = await fetch(url, {
    method: "POST",
    headers: { Authorization: `OAuth ${TOKEN}`, offset: "0", file_size: String(buf.length), "Content-Type": "application/octet-stream" },
    body: buf,
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error || j.success === false) throw new Error(j.error?.message || j.debug_info?.message || `Subida falló (HTTP ${r.status})`);
  return j;
}

async function publicarIG(buf, caption) {
  const c = await graph(`${IG}/media`, { media_type: "REELS", upload_type: "resumable", caption, share_to_feed: "true" });
  await rupload(`https://rupload.facebook.com/ig-api-upload/${V}/${c.id}`, buf);
  // Instagram procesa el video: esperamos hasta 8 minutos.
  for (let i = 0; i < 48; i++) {
    await sleep(10000);
    const s = await graph(c.id, { fields: "status_code,status" }, "GET");
    if (s.status_code === "FINISHED") break;
    if (s.status_code === "ERROR" || s.status_code === "EXPIRED") throw new Error(`Instagram no pudo procesar el video (${s.status || s.status_code})`);
    if (i === 47) throw new Error("Instagram tardó demasiado en procesar el video");
  }
  const p = await graph(`${IG}/media_publish`, { creation_id: c.id });
  let link;
  try {
    link = (await graph(p.id, { fields: "permalink" }, "GET")).permalink;
  } catch {}
  return { id: p.id, link };
}

async function publicarFB(buf, caption) {
  const s = await graph(`${PAGE}/video_reels`, { upload_phase: "start" });
  await rupload(s.upload_url || `https://rupload.facebook.com/video-upload/${V}/${s.video_id}`, buf);
  await graph(`${PAGE}/video_reels`, { upload_phase: "finish", video_id: s.video_id, video_state: "PUBLISHED", description: caption });
  return { id: s.video_id, link: `https://www.facebook.com/reel/${s.video_id}` };
}

// ---------- TikTok vía Buffer ----------
async function buffer(query, variables) {
  const r = await fetch("https://api.buffer.com", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${BUFFER_KEY}` },
    body: JSON.stringify({ query, variables }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.errors?.length) throw new Error(j.errors?.[0]?.message || `Buffer HTTP ${r.status}`);
  return j.data;
}

async function enviarTiktok(r, caption) {
  const d = await buffer(
    `mutation Crear($input: CreatePostInput!) {
      createPost(input: $input) {
        ... on PostActionSuccess { post { id status } }
        ... on MutationError { message }
      }
    }`,
    {
      input: {
        channelId: TK_CHANNEL,
        text: caption.slice(0, 2200),
        schedulingType: "automatic",
        mode: "shareNow",
        assets: [{ video: { url: r.url } }],
        metadata: { tiktok: { isAiGenerated: !!cfg.tiktokIA } },
      },
    }
  );
  const res = d.createPost;
  if (!res?.post?.id) throw new Error(res?.message || "Buffer no aceptó el video");
  return res.post.id;
}

async function estadoTiktok(id) {
  const d = await buffer(
    `query Ver($input: PostInput!) { post(input: $input) { id status externalLink error { message } } }`,
    { input: { id } }
  );
  return d.post;
}

const diaAR = (iso) => new Date(new Date(iso).getTime() - 3 * 3600e3).toISOString().slice(0, 10);
function idsTiktok() {
  const s = new Set();
  if (!cfg.tiktok) return s;
  const porDia = new Map();
  for (const r of estado.reels) {
    const d = diaAR(r.programado);
    if (!porDia.has(d)) porDia.set(d, []);
    porDia.get(d).push(r);
  }
  for (const lista of porDia.values())
    lista.sort((a, b) => a.programado.localeCompare(b.programado)).slice(0, TIKTOK_MAX_DIA).forEach((r) => s.add(r.id));
  return s;
}

const metaOk = !!(TOKEN && PAGE);
const tkOk = !!(BUFFER_KEY && TK_CHANNEL);
const tkIds = idsTiktok();
const vaTk = (r) => tkOk && tkIds.has(r.id);
const hecho = (p) => p?.estado === "ok" || p?.estado === "enviado";
const listo = (r, l) =>
  (!metaOk || (l?.ig?.estado === "ok" && (!cfg.facebook || l?.fb?.estado === "ok"))) && (!vaTk(r) || hecho(l?.tk));

const avisos = [];
if (!metaOk) avisos.push("Falta conectar Meta (Instagram/Facebook) en los secretos del repo.");
if (cfg.tiktok && !tkOk) avisos.push("Falta conectar TikTok (Buffer) en los secretos del repo.");

// 1) TikTok: revisar los que ya se le pasaron a Buffer.
if (tkOk) {
  const enviados = Object.entries(log.reels).filter(([, l]) => l.tk?.estado === "enviado").slice(0, 10);
  for (const [id, l] of enviados) {
    try {
      const p = await estadoTiktok(l.tk.id);
      if (p.status === "sent") l.tk = { ...l.tk, estado: "ok", link: p.externalLink || undefined, fecha: new Date().toISOString() };
      else if (p.status === "error") l.tk = { ...l.tk, estado: "error", error: p.error?.message || "Buffer no pudo publicarlo en TikTok", fecha: new Date().toISOString() };
      console.log(`TikTok ${id}: ${p.status}`);
    } catch (e) {
      console.log(`No se pudo consultar Buffer para ${id}: ${e.message}`);
    }
  }
}

// 2) Publicar los vencidos.
const vencidos = estado.reels
  .filter((r) => {
    const t = new Date(r.programado).getTime();
    const l = log.reels[r.id];
    return t <= ahora && !listo(r, l) && (l?.intentos ?? 0) < MAX_INTENTOS;
  })
  .sort((a, b) => a.programado.localeCompare(b.programado))
  .slice(0, MAX_POR_CORRIDA);

const necesitaMeta = (l) => metaOk && (l?.ig?.estado !== "ok" || (cfg.facebook && l?.fb?.estado !== "ok"));
if (vencidos.some((r) => necesitaMeta(log.reels[r.id]))) {
  try {
    IG = (await graph(PAGE, { fields: "instagram_business_account" }, "GET")).instagram_business_account?.id;
    if (!IG) throw new Error("La página de Facebook no tiene una cuenta de Instagram profesional conectada");
  } catch (e) {
    avisos.push(`No se pudo leer la cuenta de Instagram: ${e.message}`);
  }
}

for (const r of vencidos) {
  const l = (log.reels[r.id] ??= {});
  const fecha = () => new Date().toISOString();
  if (ahora - new Date(r.programado).getTime() > TOLERANCIA_ATRASO) {
    const err = { estado: "error", error: "Se pasó la hora por más de 24 h y no se publicó", fecha: fecha() };
    if (metaOk && l.ig?.estado !== "ok") l.ig = err;
    if (vaTk(r) && !hecho(l.tk)) l.tk = err;
    l.intentos = MAX_INTENTOS;
    continue;
  }
  l.intentos = (l.intentos ?? 0) + 1;
  console.log(`Publicando ${r.id} (${r.nombre}), intento ${l.intentos}`);
  const caption = captionDe(r);

  // TikTok primero: Buffer baja el video solo, no hace falta descargarlo.
  if (vaTk(r) && !hecho(l.tk)) {
    try {
      l.tk = { estado: "enviado", id: await enviarTiktok(r, caption), fecha: fecha() };
      console.log(`  TikTok enviado a Buffer (${l.tk.id})`);
    } catch (e) {
      l.tk = { estado: "error", error: e.message, fecha: fecha() };
      console.log(`  TikTok ERROR ${e.message}`);
    }
  }

  if (!necesitaMeta(l) || !IG) continue;
  let buf;
  try {
    const res = await fetch(r.url);
    if (!res.ok) throw new Error(`No se pudo bajar el video (HTTP ${res.status})`);
    buf = Buffer.from(await res.arrayBuffer());
  } catch (e) {
    l.ig = { estado: "error", error: e.message, fecha: fecha() };
    continue;
  }
  if (l.ig?.estado !== "ok") {
    try {
      l.ig = { estado: "ok", ...(await publicarIG(buf, caption)), fecha: fecha() };
      console.log(`  Instagram OK ${l.ig.link ?? ""}`);
    } catch (e) {
      l.ig = { estado: "error", error: e.message, fecha: fecha() };
      console.log(`  Instagram ERROR ${e.message}`);
    }
  }
  if (cfg.facebook && l.fb?.estado !== "ok") {
    try {
      l.fb = { estado: "ok", ...(await publicarFB(buf, caption)), fecha: fecha() };
      console.log(`  Facebook OK ${l.fb.link}`);
    } catch (e) {
      l.fb = { estado: "error", error: e.message, fecha: fecha() };
      console.log(`  Facebook ERROR ${e.message}`);
    }
  }
}

if (avisos.length) log.aviso = avisos.join(" ");
else delete log.aviso;
avisos.forEach((a) => console.log(a));

const huboCambios = JSON.stringify(log) !== antes;
const latidoViejo = !log.ultimaCorrida || ahora - new Date(log.ultimaCorrida).getTime() > LATIDO;
if (huboCambios || latidoViejo) {
  log.ultimaCorrida = new Date(ahora).toISOString();
  await writeFile(`${DIR}/log.json`, JSON.stringify(log, null, 1));
  console.log("log.json actualizado");
} else console.log("Nada para publicar.");
