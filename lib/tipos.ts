// Tipos compartidos entre la web, el publicador (GitHub Actions) y la sesión de captions.
import { BANCO_SACACORCHOS } from "./banco";

// Todo vive en la rama `datos` del repo:
//   estado.json   → lo escribe la web (config + reels programados)
//   captions.json → lo escribe Claude cuando le pedís "captions"
//   log.json      → lo escribe el publicador (qué se publicó y qué falló)
// Cada archivo tiene un solo dueño, así nunca se pisan.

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
};

export type Estado = { version: 1; config: Config; reels: Reel[] };

export type CaptionsFile = Record<string, { texto: string; fecha: string }>;

// "enviado": solo TikTok, ya se le pasó a Buffer y falta que Buffer confirme que salió.
export type Publicacion = { estado: "ok" | "error" | "enviado"; id?: string; link?: string; error?: string; fecha: string };

/** TikTok deja unos 15 videos por día por cuenta: van los primeros 15 de cada día. */
export const TIKTOK_MAX_DIA = 15;
export type LogFile = {
  ultimaCorrida?: string;
  aviso?: string;
  reels: Record<string, { ig?: Publicacion; fb?: Publicacion; tk?: Publicacion; intentos?: number; borrado?: boolean }>;
};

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

/** Estado de un reel visto desde la web, mezclando los tres archivos. */
export type EstadoReel = "sin_caption" | "listo" | "publicando" | "publicado" | "parcial" | "error";

export type ReelVista = Reel & {
  caption: string; // el que se va a publicar
  captionOrigen: "manual" | "claude" | "banco" | "respaldo";
  estadoReel: EstadoReel;
  ig?: Publicacion;
  fb?: Publicacion;
  tk?: Publicacion;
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
  if (!cfg.tiktok) return s;
  const porDia = new Map<string, Reel[]>();
  for (const r of reels) {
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

export function vista(e: Estado, captions: CaptionsFile, log: LogFile): ReelVista[] {
  const tk = idsTiktok(e.reels, e.config);
  return e.reels
    .map((r) => {
      const { texto, origen } = captionDe(r, captions, e.config);
      const l = log.reels[r.id] ?? {};
      const vaTiktok = tk.has(r.id) || !!l.tk;
      const redes = [l.ig, ...(e.config.facebook || l.fb ? [l.fb] : []), ...(vaTiktok ? [l.tk] : [])];
      const algunaOk = redes.some((p) => p?.estado === "ok" || p?.estado === "enviado");
      const algunError = redes.some((p) => p?.estado === "error");
      let estadoReel: EstadoReel;
      if (redes.every((p) => p?.estado === "ok")) estadoReel = "publicado";
      else if (algunaOk) estadoReel = algunError ? "parcial" : "publicando";
      else if (algunError) estadoReel = "error";
      else if (new Date(r.programado).getTime() <= Date.now()) estadoReel = "publicando";
      else estadoReel = origen === "respaldo" ? "sin_caption" : "listo";
      return { ...r, caption: texto, captionOrigen: origen, estadoReel, ig: l.ig, fb: l.fb, tk: l.tk, vaTiktok };
    })
    .sort((a, b) => a.programado.localeCompare(b.programado));
}

/** Un reel ya no se puede tocar cuando empezó a publicarse. */
export const bloqueado = (r: ReelVista) => r.estadoReel === "publicado" || r.estadoReel === "parcial" || !!r.ig || !!r.fb || !!r.tk;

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
