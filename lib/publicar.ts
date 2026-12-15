import "server-only";
// Lo que pasa con cada reel en cada red. Todo es idempotente: si un paso se repite, no publica dos veces.
import { cambiar, leerTodo } from "./github";
import { encolar, hashCorto, type Evento } from "./agenda";
import { fbBorrar, fbSubir, fbVivo, igCrear, igEstado, igPublicar, metaConectado } from "./meta";
import { bufferConectado, tkEnviar, tkVivo } from "./buffer";
import { captionDe, idsTiktok, quiere, FB_MAX_ANTICIPO, FB_MIN_ANTICIPO, type Estado, type Reel } from "./tipos";

const ahoraISO = () => new Date().toISOString();
const PREP_ANTES = 5 * 60e3;
const corto = (e: unknown) => (e instanceof Error ? e.message : String(e)).slice(0, 300);

/** Guarda los campos de un reel sobre la última versión del estado. Si el reel se borró mientras tanto, devuelve false. */
async function guardar(id: string, msg: string, fn: (r: Reel, e: Estado) => void) {
  let existe = true;
  await cambiar(msg, (e) => {
    const r = e.reels.find((x) => x.id === id);
    if (!r) {
      existe = false;
      return;
    }
    fn(r, e);
  });
  return existe;
}

/**
 * SYNC: deja el reel como tiene que estar según su hora y caption actuales.
 * - Facebook: lo sube y lo PROGRAMA en Meta (o lo reprograma si cambió la hora o el caption).
 * - Agenda el disparo de Instagram/TikTok para 5 minutos antes de la hora.
 */
export async function sync(id: string) {
  const { estado, captions } = await leerTodo();
  const r = estado.reels.find((x) => x.id === id);
  if (!r) return;
  const T = new Date(r.programado).getTime();
  const falta = T - Date.now();
  if (falta < 60e3) return; // ya está en manos del paso de publicación
  const caption = captionDe(r, captions, estado.config).texto;

  // ---- Facebook ----
  let fbNuevo: Reel["fb"] | undefined | null; // undefined = no tocar, null = borrar
  const fbYaSalio = !!(r.fb?.para && new Date(r.fb.para).getTime() <= Date.now());
  if (metaConectado() && r.fb?.estado !== "publicado" && !fbYaSalio) {
    const quiereFb = quiere(r, "fb", estado.config) ? (falta >= FB_MIN_ANTICIPO && falta <= FB_MAX_ANTICIPO ? "programado" : "pendiente") : "nada";
    const vigente = r.fb?.estado === "programado" && r.fb.para === r.programado && r.fb.texto === caption;
    if (r.fb?.videoId && (!vigente || quiereFb !== "programado")) {
      await fbBorrar(r.fb.videoId);
      fbNuevo = null;
    }
    if (quiereFb === "programado" && !vigente) {
      try {
        const videoId = await fbSubir(r.url, caption, new Date(T));
        fbNuevo = { estado: "programado", videoId, para: r.programado, texto: caption, fecha: ahoraISO() };
      } catch (e) {
        fbNuevo = { estado: "error", error: `No se pudo programar en Facebook: ${corto(e)}`, para: r.programado, texto: caption, fecha: ahoraISO() };
      }
    } else if (quiereFb === "pendiente" && r.fb?.estado !== "pendiente") fbNuevo = { estado: "pendiente", para: r.programado };
    else if (quiereFb === "nada" && r.fb) fbNuevo = null;
  }

  // ---- Agenda de Instagram/TikTok ----
  let agendar = false;
  if (r.agenda !== r.programado) {
    await encolar({ id, paso: "prep", t: r.programado }, new Date(T - PREP_ANTES), `prep-${id}-${hashCorto(r.programado)}`);
    agendar = true;
  }

  if (fbNuevo === undefined && !agendar) return;
  const existe = await guardar(id, `Sync ${id}`, (x) => {
    if (fbNuevo === null) delete x.fb;
    else if (fbNuevo) x.fb = fbNuevo;
    if (agendar && x.programado === r.programado) x.agenda = r.programado;
  });
  // Si lo borraron mientras lo programábamos, sacamos el reel de Facebook.
  if (!existe && fbNuevo?.videoId) await fbBorrar(fbNuevo.videoId).catch(() => {});
}

/** PREP: 5 minutos antes, Instagram baja el video y lo deja listo para publicar. */
export async function prep(ev: Evento) {
  const { estado, captions } = await leerTodo();
  const r = estado.reels.find((x) => x.id === ev.id);
  if (!r || r.programado !== ev.t) return; // se movió o se borró: este disparo ya no vale
  const T = new Date(r.programado).getTime();
  if (Date.now() < T - PREP_ANTES - 2 * 60e3) {
    // Llegó antes porque faltaban más de 6 días: de paso revisamos Facebook y volvemos a encolar.
    await sync(r.id).catch((e) => console.error("sync", e));
    await encolar({ id: r.id, paso: "prep", t: r.programado }, new Date(T - PREP_ANTES));
    return;
  }
  if (metaConectado() && quiere(r, "ig", estado.config) && r.ig?.estado !== "publicado" && !(r.ig?.container && r.ig.para === r.programado)) {
    const caption = captionDe(r, captions, estado.config).texto;
    let ig: Reel["ig"];
    try {
      ig = { estado: "preparando", container: await igCrear(r.url, caption), para: r.programado, fecha: ahoraISO() };
    } catch (e) {
      ig = { estado: "preparando", para: r.programado, error: corto(e), fecha: ahoraISO() }; // reintenta en la publicación
    }
    await guardar(r.id, `Instagram prepara ${r.id}`, (x) => (x.ig = ig));
  }
  await encolar({ id: r.id, paso: "pub", t: r.programado, n: 0 }, new Date(T), `pub-${r.id}-${hashCorto(r.programado)}`);
}

/** PUB: a la hora exacta. Instagram se publica, TikTok se manda a Buffer, Facebook (si no estaba programado) se sube. */
export async function pub(ev: Evento) {
  const { estado, captions } = await leerTodo();
  const r = estado.reels.find((x) => x.id === ev.id);
  if (!r || r.programado !== ev.t) return;
  const n = ev.n ?? 0;
  const caption = captionDe(r, captions, estado.config).texto;
  const cambios: Partial<Reel> = {};
  let reintentar = false;

  // ---- TikTok (primero: Buffer baja el video solo) ----
  const vaTk = idsTiktok(estado.reels, estado.config).has(r.id);
  if (vaTk && !r.tk && bufferConectado()) {
    try {
      cambios.tk = { estado: "enviado", postId: await tkEnviar(r.url, caption, estado.config.tiktokIA), fecha: ahoraISO() };
    } catch (e) {
      cambios.tk = { estado: "error", error: corto(e), fecha: ahoraISO() };
    }
  }

  if (metaConectado()) {
    // ---- Instagram ----
    if (quiere(r, "ig", estado.config) && r.ig?.estado !== "publicado" && !(r.ig?.estado === "error" && n > 0)) {
      try {
        let container = r.ig?.para === r.programado ? r.ig.container : undefined;
        if (!container) container = await igCrear(r.url, caption);
        const st = await igEstado(container);
        if (st === "FINISHED") {
          const p = await igPublicar(container);
          cambios.ig = { estado: "publicado", container, para: r.programado, mediaId: p.id, link: p.link, fecha: ahoraISO() };
        } else if (st === "ERROR" || st === "EXPIRED") {
          if (n < 2) cambios.ig = { estado: "preparando", para: r.programado, error: `Instagram no pudo procesar el video, reintentando`, fecha: ahoraISO() };
          else cambios.ig = { estado: "error", error: "Instagram no pudo procesar el video", fecha: ahoraISO() };
          reintentar = n < 2;
        } else {
          // Todavía procesando: volvemos a mirar en 20 segundos (hasta ~10 minutos).
          cambios.ig = { estado: "preparando", container, para: r.programado, fecha: ahoraISO() };
          if (n < 30) reintentar = true;
          else cambios.ig = { estado: "error", error: "Instagram tardó demasiado en procesar el video", fecha: ahoraISO() };
        }
      } catch (e) {
        if (n < 3) reintentar = true;
        cambios.ig = n < 3 ? { estado: "preparando", para: r.programado, error: corto(e), fecha: ahoraISO() } : { estado: "error", error: corto(e), fecha: ahoraISO() };
      }
    }
    // ---- Facebook que no quedó programado en Meta ----
    if (quiere(r, "fb", estado.config) && (!r.fb || r.fb.estado === "pendiente" || (r.fb.estado === "error" && n === 0))) {
      try {
        const videoId = await fbSubir(r.url, caption);
        cambios.fb = { estado: "publicado", videoId, link: `https://www.facebook.com/reel/${videoId}`, fecha: ahoraISO() };
      } catch (e) {
        cambios.fb = { estado: "error", error: corto(e), fecha: ahoraISO() };
      }
    }
  }

  if (Object.keys(cambios).length) await guardar(r.id, `Publicar ${r.id}`, (x) => Object.assign(x, cambios));
  if (reintentar) await encolar({ id: r.id, paso: "pub", t: r.programado, n: n + 1 }, new Date(Date.now() + 20e3));
}

/** Consulta a Meta y Buffer el estado real de los reels que están por cambiar y guarda lo nuevo. */
export async function revisarVivos(estado: Estado, ids?: Set<string>) {
  const ahora = Date.now();
  const cambios = new Map<string, Partial<Reel>>();
  const revisar = estado.reels.filter((r) => {
    if (ids?.has(r.id)) return true;
    const T = new Date(r.programado).getTime();
    return (r.fb?.estado === "programado" && T <= ahora + 60e3) || r.tk?.estado === "enviado";
  });
  await Promise.all(
    revisar.slice(0, 20).map(async (r) => {
      const c: Partial<Reel> = {};
      if (metaConectado() && r.fb?.videoId && (r.fb.estado === "programado" || r.fb.estado === "publicado")) {
        try {
          const v = await fbVivo(r.fb.videoId);
          if (v.estado === "publicado" && r.fb.estado !== "publicado") c.fb = { ...r.fb, estado: "publicado", link: v.link, fecha: ahoraISO() };
          else if (v.estado === "error") c.fb = { ...r.fb, estado: "error", error: v.error };
          else if (v.estado === "no_existe" && r.fb.estado === "programado") c.fb = { estado: "error", error: "El reel ya no está en Facebook (¿se borró desde Business Suite?)" };
          else if (v.link && v.link !== r.fb.link) c.fb = { ...r.fb, link: v.link };
        } catch (e) {
          console.error("fbVivo", e);
        }
      }
      if (bufferConectado() && r.tk?.estado === "enviado" && r.tk.postId) {
        try {
          const v = await tkVivo(r.tk.postId);
          if (v.status === "sent") c.tk = { ...r.tk, estado: "publicado", link: v.link, fecha: ahoraISO() };
          else if (v.status === "error") c.tk = { ...r.tk, estado: "error", error: v.error || "Buffer no pudo publicarlo en TikTok" };
        } catch (e) {
          console.error("tkVivo", e);
        }
      }
      if (Object.keys(c).length) cambios.set(r.id, c);
    })
  );
  if (!cambios.size) return estado;
  return cambiar(`Estado real de ${cambios.size} reel(s)`, (e) => {
    for (const x of e.reels) if (cambios.has(x.id)) Object.assign(x, cambios.get(x.id));
  });
}

/** Encola un sync (deduplicado: el mismo reel con la misma hora y caption, como mucho uno cada 10 minutos). */
export async function pedirSync(r: Reel, caption: string) {
  const balde = Math.floor(Date.now() / 600e3);
  await encolar({ id: r.id, paso: "sync" }, undefined, `sync-${r.id}-${hashCorto(r.programado + caption + (r.fb?.estado ?? ""))}-${balde}`);
}
