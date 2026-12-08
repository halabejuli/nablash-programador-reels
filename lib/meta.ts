import "server-only";
// Meta Graph API: Facebook (reels programados de verdad en la página) e Instagram (publicación al minuto).
const V = process.env.GRAPH_VERSION || "v27.0";
const G = `https://graph.facebook.com/${V}`;
const PAGE = () => {
  const p = process.env.FB_PAGE_ID;
  if (!p) throw new Error("Falta FB_PAGE_ID en Vercel.");
  return p;
};
const BASE = () => {
  const t = process.env.META_TOKEN;
  if (!t) throw new Error("Falta conectar Meta (META_TOKEN) en Vercel.");
  return t;
};

export const metaConectado = () => !!(process.env.META_TOKEN && process.env.FB_PAGE_ID);

async function graph(path: string, params: Record<string, string> = {}, method: "GET" | "POST" | "DELETE" = "POST", token?: string) {
  const body = new URLSearchParams({ ...params, access_token: token ?? (await pageToken()) });
  const url = `${G}/${path}`;
  const r = method === "GET" ? await fetch(`${url}?${body}`, { cache: "no-store" }) : await fetch(url, { method, body, cache: "no-store" });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) {
    const e = new Error(j.error?.error_user_msg || j.error?.message || `Meta HTTP ${r.status}`) as Error & { code?: number };
    e.code = j.error?.code;
    throw e;
  }
  return j;
}

let cache: { page?: string; ig?: string; t?: number } = {};

/** Token de la página: si META_TOKEN es de usuario, lo cambia por el de la página (que no vence). */
export async function pageToken(): Promise<string> {
  if (cache.page && Date.now() - (cache.t ?? 0) < 3600e3) return cache.page;
  const base = BASE();
  let tok = base;
  try {
    const j = await graph(PAGE(), { fields: "access_token" }, "GET", base);
    if (j.access_token) tok = j.access_token;
  } catch {}
  cache = { ...cache, page: tok, t: Date.now() };
  return tok;
}

export async function igId(): Promise<string> {
  if (cache.ig) return cache.ig;
  const j = await graph(PAGE(), { fields: "instagram_business_account" }, "GET");
  const id = j.instagram_business_account?.id;
  if (!id) throw new Error("La página de Facebook no tiene una cuenta de Instagram profesional conectada.");
  cache.ig = id;
  return id;
}

// ---------- Facebook ----------
/** Sube el reel a la página. Con `cuando` queda PROGRAMADO en Meta; sin `cuando` se publica ya. */
export async function fbSubir(videoUrl: string, caption: string, cuando?: Date): Promise<string> {
  const tok = await pageToken();
  const s = await graph(`${PAGE()}/video_reels`, { upload_phase: "start" });
  const up = await fetch(s.upload_url || `https://rupload.facebook.com/video-upload/${V}/${s.video_id}`, {
    method: "POST",
    headers: { Authorization: `OAuth ${tok}`, file_url: videoUrl },
    cache: "no-store",
  });
  const uj = await up.json().catch(() => ({}));
  if (!up.ok || uj.error || uj.success === false) throw new Error(uj.error?.message || uj.debug_info?.message || `Facebook no pudo bajar el video (HTTP ${up.status})`);
  const fin: Record<string, string> = { upload_phase: "finish", video_id: s.video_id, description: caption };
  if (cuando) {
    fin.video_state = "SCHEDULED";
    fin.scheduled_publish_time = String(Math.floor(cuando.getTime() / 1000));
  } else fin.video_state = "PUBLISHED";
  await graph(`${PAGE()}/video_reels`, fin);
  return s.video_id as string;
}

export async function fbBorrar(videoId: string) {
  try {
    await graph(videoId, {}, "DELETE");
  } catch (e: any) {
    if (e.code !== 100) throw e; // 100 = ya no existe
  }
}

export type FbVivo = { estado: "programado" | "publicado" | "procesando" | "error" | "no_existe"; link?: string; cuando?: string; error?: string };

export async function fbVivo(videoId: string): Promise<FbVivo> {
  try {
    const j = await graph(videoId, { fields: "status,published,scheduled_publish_time,permalink_url" }, "GET");
    const link = j.permalink_url ? (j.permalink_url.startsWith("http") ? j.permalink_url : `https://www.facebook.com${j.permalink_url}`) : `https://www.facebook.com/reel/${videoId}`;
    const st = j.status ?? {};
    if (st.video_status === "error") return { estado: "error", error: st.processing_phase?.errors?.[0]?.message || "Facebook no pudo procesar el video" };
    const pub = st.publishing_phase?.publish_status;
    if (j.published || pub === "published") return { estado: "publicado", link };
    if (j.scheduled_publish_time || pub === "scheduled") {
      const t = j.scheduled_publish_time ?? st.publishing_phase?.publish_time;
      return { estado: "programado", cuando: t ? new Date(typeof t === "number" ? t * 1000 : t).toISOString() : undefined, link };
    }
    return { estado: "procesando" };
  } catch (e: any) {
    if (e.code === 100) return { estado: "no_existe" };
    throw e;
  }
}

// ---------- Instagram ----------
/** Crea el contenedor del reel (Instagram baja el video y lo procesa). */
export async function igCrear(videoUrl: string, caption: string): Promise<string> {
  const j = await graph(`${await igId()}/media`, { media_type: "REELS", video_url: videoUrl, caption, share_to_feed: "true" });
  return j.id;
}

export async function igEstado(container: string): Promise<"FINISHED" | "IN_PROGRESS" | "ERROR" | "EXPIRED" | "PUBLISHED" | string> {
  const j = await graph(container, { fields: "status_code" }, "GET");
  return j.status_code;
}

export async function igPublicar(container: string): Promise<{ id: string; link?: string }> {
  const p = await graph(`${await igId()}/media_publish`, { creation_id: container });
  let link: string | undefined;
  try {
    link = (await graph(p.id, { fields: "permalink" }, "GET")).permalink;
  } catch {}
  return { id: p.id, link };
}

// ---------- Estado de la conexión ----------
export async function metaSalud() {
  const base = BASE();
  const out: { ok: boolean; pagina?: string; instagram?: string; vence?: string | null; error?: string } = { ok: false };
  try {
    const p = await graph(PAGE(), { fields: "name,instagram_business_account{username}" }, "GET");
    out.pagina = p.name;
    out.instagram = p.instagram_business_account?.username;
    try {
      const d = await graph("debug_token", { input_token: base }, "GET", base);
      const exp = d.data?.expires_at;
      out.vence = exp ? new Date(exp * 1000).toISOString() : null;
    } catch {}
    out.ok = !!out.instagram;
    if (!out.instagram) out.error = "La página no tiene Instagram conectado.";
  } catch (e) {
    out.error = (e as Error).message;
  }
  return out;
}
