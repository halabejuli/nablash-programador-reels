// Tipos compartidos de la web.
import { BANCO_SACACORCHOS } from "./banco";

// Todo vive en la rama `datos` del repo:
//   estado.json   → config + reels programados + qué pasó en cada red (lo escribe la web)
//   captions.json → lo escribe Claude cuando le pedís "captions"

export type Producto = { nombre: string; palabra: string };

export type Config = {
  inicio: string; // "07:00"
  fin: string; // "23:00"
  variacion: boolean; // mover unos minutos al azar cada horario
  facebook: boolean; // publicar también en la página de Facebook
  tiktok: boolean; // publicar también en TikTok (vía Buffer), los primeros TIKTOK_MAX_DIA de cada día
  tiktokIA: boolean; // marcar en TikTok que el video está hecho con IA
  productos: Producto[];
  respaldo: string; // caption si no hay ninguno del banco ni de Claude. {PALABRA} se reemplaza.
  banco: Record<string, string[]>; // captions de backup por producto, se asignan solos al programar
};

export type Reel = {
  id: string;
  nombre: string; // nombre del archivo
  url: string; // video en Vercel Blob
  size: number;
  producto: string;
  palabra: string;
  programado: string; // ISO UTC
  frames: number; // cuántos cuadros hay en frames/<id>-<n>.jpg
  creado: string;
  captionManual?: string; // si lo editaste a mano, gana sobre el de Claude
  captionAuto?: string; // el que le tocó del banco al programarlo
  videoBorrado?: boolean; // la web borra el video de Blob cuando ya se publicó en todas las redes
  agenda?: string; // `programado` para el que ya está agendado el disparo de Instagram/TikTok
  salen?: Redes; // en qué redes sale este reel (si falta, se usan los ajustes generales)
  fb?: FbInfo;
  ig?: IgInfo;
  tk?: TkInfo;
};

/** Facebook: "programado" = el reel ya está subido y programado en Meta. "pendiente" = se sube a la hora (faltan <15 min o >28 días). */
export type FbInfo = { estado: "programado" | "pendiente" | "publicado" | "error"; videoId?: string; para?: string; texto?: string; link?: string; error?: string; fecha?: string };
/** Instagram no deja programar por API: se prepara 5 min antes y se publica al minuto exacto. */
export type IgInfo = { estado: "preparando" | "publicado" | "error"; container?: string; para?: string; mediaId?: string; link?: string; error?: string; fecha?: string };
/** TikTok vía Buffer: se manda a la hora exacta; "enviado" = Buffer lo está subiendo. */
export type TkInfo = { estado: "enviado" | "publicado" | "error"; postId?: string; link?: string; error?: string; fecha?: string };

export type Red = "ig" | "fb" | "tk";
export type Redes = Record<Red, boolean>;

/** ¿Este reel sale en esta red? Lo que se eligió al programarlo gana sobre los ajustes generales. */
export function quiere(r: Pick<Reel, "salen">, red: Red, cfg: Config) {
  if (r.salen) return !!r.salen[red];
  return red === "ig" ? true : red === "fb" ? cfg.facebook : cfg.tiktok;
}

export type Estado = { version: 1; config: Config; reels: Reel[] };

export type CaptionsFile = Record<string, { texto: string; fecha: string }>;

/** TikTok deja unos 15 videos por día por cuenta: van los primeros 15 de cada día. */
export const TIKTOK_MAX_DIA = 15;
/** Facebook acepta reels programados con al menos 10 minutos de anticipación (dejamos margen). */
export const FB_MIN_ANTICIPO = 15 * 60e3;
export const FB_MAX_ANTICIPO = 28 * 86400e3;

export const DEFAULT_CONFIG: Config = {
  inicio: "07:00",
  fin: "23:00",
  variacion: true,
  facebook: true,
  tiktok: true,
  tiktokIA: true,
  productos: [{ nombre: "Sacacorchos eléctrico", palabra: "VINO" }],
  banco: { "Sacacorchos eléctrico": BANCO_SACACORCHOS },
  respaldo:
    "Hasta 15% OFF en tu primera compra\nEnvío gratis a todo el país\nComentá {PALABRA} y te mando el link, o conseguilo desde el link de nuestro perfil",
};

export function normalizeConfig(c: Partial<Config> | undefined): Config {
  const x = { ...DEFAULT_CONFIG, ...(c ?? {}) };
  const okHora = (h: string) => /^\d{2}:\d{2}$/.test(h);
  if (!okHora(x.inicio)) x.inicio = DEFAULT_CONFIG.inicio;
  if (!okHora(x.fin)) x.fin = DEFAULT_CONFIG.fin;
  x.banco = x.banco && typeof x.banco === "object" ? x.banco : { ...DEFAULT_CONFIG.banco };
  for (const k of Object.keys(x.banco)) x.banco[k] = (x.banco[k] ?? []).map((t) => String(t).trim()).filter(Boolean);
  x.productos = (x.productos ?? []).filter((p) => p?.nombre?.trim()).map((p) => ({ nombre: p.nombre.trim(), palabra: (p.palabra ?? "").trim().toUpperCase() }));
  return x;
}

/** Estado de un reel visto desde la web. */
export type EstadoReel = "programando" | "programado" | "publicando" | "publicado" | "parcial" | "error";
export type EstadoRed = "omitida" | "programando" | "programado" | "en_cola" | "publicando" | "publicado" | "error";
export type RedVista = { estado: EstadoRed; link?: string; error?: string };

export type ReelVista = Reel & {
  caption: string; // el que se va a publicar
  captionOrigen: "manual" | "claude" | "banco" | "respaldo";
  estadoReel: EstadoReel;
  redes: { ig: RedVista; fb: RedVista; tk: RedVista };
  vaTiktok: boolean;
};

export function captionDe(r: Reel, captions: CaptionsFile, cfg: Config): { texto: string; origen: ReelVista["captionOrigen"] } {
  if (r.captionManual?.trim()) return { texto: r.captionManual, origen: "manual" };
  const c = captions[r.id]?.texto;
  if (c?.trim()) return { texto: c, origen: "claude" };
  if (r.captionAuto?.trim()) return { texto: r.captionAuto.replaceAll("{PALABRA}", r.palabra || "INFO"), origen: "banco" };
  return { texto: cfg.respaldo.replaceAll("{PALABRA}", r.palabra || "INFO"), origen: "respaldo" };
}

/** Día en hora Argentina (UTC-3) de un ISO. */
const diaAR = (iso: string) => new Date(new Date(iso).getTime() - 3 * 3600e3).toISOString().slice(0, 10);

/** Ids de los reels que también van a TikTok: los primeros TIKTOK_MAX_DIA de cada día. */
export function idsTiktok(reels: Reel[], cfg: Config): Set<string> {
  const s = new Set<string>();
  const porDia = new Map<string, Reel[]>();
  for (const r of reels) {
    if (!quiere(r, "tk", cfg) && !r.tk) continue;
    const d = diaAR(r.programado);
    if (!porDia.has(d)) porDia.set(d, []);
    porDia.get(d)!.push(r);
  }
  for (const lista of porDia.values())
    lista
      .sort((a, b) => a.programado.localeCompare(b.programado))
      .slice(0, TIKTOK_MAX_DIA)
      .forEach((r) => s.add(r.id));
  return s;
}

export function vista(e: Estado, captions: CaptionsFile, ahora = Date.now()): ReelVista[] {
  const tkIds = idsTiktok(e.reels, e.config);
  return e.reels
    .map((r) => {
      const { texto, origen } = captionDe(r, captions, e.config);
      const T = new Date(r.programado).getTime();
      const paso = T <= ahora;
      const agendado = r.agenda === r.programado;
      const vaTiktok = tkIds.has(r.id) || !!r.tk;

      let ig: RedVista;
      if (!quiere(r, "ig", e.config) && !r.ig) ig = { estado: "omitida" };
      else if (r.ig?.estado === "publicado") ig = { estado: "publicado", link: r.ig.link };
      else if (r.ig?.estado === "error") ig = { estado: "error", error: r.ig.error };
      else ig = { estado: paso ? "publicando" : agendado ? "en_cola" : "programando" };

      let fb: RedVista;
      if (!quiere(r, "fb", e.config) && !r.fb) fb = { estado: "omitida" };
      else if (r.fb?.estado === "publicado") fb = { estado: "publicado", link: r.fb.link };
      else if (r.fb?.estado === "error") fb = { estado: "error", error: r.fb.error };
      else if (r.fb?.estado === "programado" && r.fb.para === r.programado && r.fb.texto === texto) fb = { estado: paso ? "publicando" : "programado", link: r.fb.link };
      else if (r.fb?.estado === "pendiente" && agendado) fb = { estado: paso ? "publicando" : "en_cola" };
      else fb = { estado: paso ? "publicando" : "programando" };

      let tk: RedVista;
      const soloTk = !quiere(r, "ig", e.config) && !quiere(r, "fb", e.config);
      if (!vaTiktok && soloTk && quiere(r, "tk", e.config)) tk = { estado: "error", error: "TikTok deja 15 reels por día y este quedó afuera. Movelo a otro día." };
      else if (!vaTiktok) tk = { estado: "omitida" };
      else if (r.tk?.estado === "publicado") tk = { estado: "publicado", link: r.tk.link };
      else if (r.tk?.estado === "error") tk = { estado: "error", error: r.tk.error };
      else if (r.tk?.estado === "enviado") tk = { estado: "publicando" };
      else tk = { estado: paso ? "publicando" : agendado ? "en_cola" : "programando" };

      const activas = [ig, fb, tk].filter((x) => x.estado !== "omitida");
      let estadoReel: EstadoReel;
      if (activas.every((x) => x.estado === "publicado")) estadoReel = "publicado";
      else if (activas.some((x) => x.estado === "error")) estadoReel = activas.some((x) => x.estado === "publicado") ? "parcial" : "error";
      else if (activas.some((x) => x.estado === "publicando" || x.estado === "publicado")) estadoReel = "publicando";
      else if (activas.some((x) => x.estado === "programando")) estadoReel = "programando";
      else estadoReel = "programado";
      return { ...r, caption: texto, captionOrigen: origen, estadoReel, redes: { ig, fb, tk }, vaTiktok };
    })
    .sort((a, b) => a.programado.localeCompare(b.programado));
}

/** Un reel ya no se puede tocar cuando empezó a publicarse (o le faltan menos de 6 minutos: Instagram ya lo está preparando). */
export const bloqueado = (r: ReelVista, ahora = Date.now()) =>
  !!(r.ig || r.tk || r.fb?.estado === "publicado") || new Date(r.programado).getTime() <= ahora + 6 * 60e3;

/**
 * Elige captions del banco para reels nuevos: primero los menos usados, nunca dos iguales el mismo día.
 * `usados` = captionAuto de los reels que ya existen.
 */
export function elegirDelBanco(banco: string[], usados: { texto: string; dia: string }[], nuevos: { dia: string }[], rnd = Math.random): (string | undefined)[] {
  if (!banco.length) return nuevos.map(() => undefined);
  const cuenta = new Map(banco.map((t) => [t, 0]));
  const porDia = new Map<string, Set<string>>();
  const marcar = (t: string, dia: string) => {
    if (cuenta.has(t)) cuenta.set(t, cuenta.get(t)! + 1);
    if (!porDia.has(dia)) porDia.set(dia, new Set());
    porDia.get(dia)!.add(t);
  };
  usados.forEach((u) => marcar(u.texto, u.dia));
  return nuevos.map(({ dia }) => {
    const ese = porDia.get(dia) ?? new Set();
    let pool = banco.filter((t) => !ese.has(t));
    if (!pool.length) pool = banco;
    const min = Math.min(...pool.map((t) => cuenta.get(t)!));
    const opciones = pool.filter((t) => cuenta.get(t) === min);
    const t = opciones[Math.floor(rnd() * opciones.length)];
    marcar(t, dia);
    return t;
  });
}
