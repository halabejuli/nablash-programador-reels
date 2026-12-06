// Publicador: corre en GitHub Actions cada 5 minutos.
// Lee la rama `datos` (en ./datos), publica en Instagram y Facebook los reels cuya hora llegó,
// y anota el resultado en datos/log.json. No usa IA.
import { readFile, writeFile } from "node:fs/promises";

const DIR = process.env.DATOS_DIR || "datos";
const V = process.env.GRAPH_VERSION || "v27.0";
const TOKEN = process.env.META_TOKEN;
let IG = null; // se lee de la página de Facebook (instagram_business_account)
const PAGE = process.env.FB_PAGE_ID;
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
const cfg = { facebook: true, respaldo: "", ...estado.config };

function captionDe(r) {
  if (r.captionManual?.trim()) return r.captionManual;
  if (captions[r.id]?.texto?.trim()) return captions[r.id].texto;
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

const listo = (l) => l?.ig?.estado === "ok" && (!cfg.facebook || l?.fb?.estado === "ok");

if (!TOKEN || !PAGE) {
  log.aviso = "Falta conectar Meta (Instagram/Facebook) en los secretos del repo.";
  console.log(log.aviso);
} else {
  delete log.aviso;
  const vencidos0 = estado.reels
    .filter((r) => {
      const t = new Date(r.programado).getTime();
      const l = log.reels[r.id];
      return t <= ahora && !listo(l) && (l?.intentos ?? 0) < MAX_INTENTOS;
    })
    .sort((a, b) => a.programado.localeCompare(b.programado))
    .slice(0, MAX_POR_CORRIDA);
  const vencidos = vencidos0;
  if (vencidos.length) {
    try {
      IG = (await graph(PAGE, { fields: "instagram_business_account" }, "GET")).instagram_business_account?.id;
      if (!IG) throw new Error("La página de Facebook no tiene una cuenta de Instagram profesional conectada");
    } catch (e) {
      log.aviso = `No se pudo leer la cuenta de Instagram: ${e.message}`;
      vencidos.length = 0;
    }
  }

  for (const r of vencidos) {
    const l = (log.reels[r.id] ??= {});
    const fecha = () => new Date().toISOString();
    if (ahora - new Date(r.programado).getTime() > TOLERANCIA_ATRASO) {
      l.ig ??= { estado: "error", error: "Se pasó la hora por más de 24 h y no se publicó", fecha: fecha() };
      l.intentos = MAX_INTENTOS;
      continue;
    }
    l.intentos = (l.intentos ?? 0) + 1;
    console.log(`Publicando ${r.id} (${r.nombre}), intento ${l.intentos}`);
    let buf;
    try {
      const res = await fetch(r.url);
      if (!res.ok) throw new Error(`No se pudo bajar el video (HTTP ${res.status})`);
      buf = Buffer.from(await res.arrayBuffer());
    } catch (e) {
      l.ig = { estado: "error", error: e.message, fecha: fecha() };
      continue;
    }
    const caption = captionDe(r);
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
}

const huboCambios = JSON.stringify(log) !== antes;
const latidoViejo = !log.ultimaCorrida || ahora - new Date(log.ultimaCorrida).getTime() > LATIDO;
if (huboCambios || latidoViejo) {
  log.ultimaCorrida = new Date(ahora).toISOString();
  await writeFile(`${DIR}/log.json`, JSON.stringify(log, null, 1));
  console.log("log.json actualizado");
} else console.log("Nada para publicar.");
