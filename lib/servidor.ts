import "server-only";
import { NextResponse } from "next/server";
import { isAuthed } from "./auth";
import { borrarVideos } from "./videos";
import { cambiar, leerTodo } from "./github";
import { encolar, limpiarRelojViejo } from "./agenda";
import { metaConectado } from "./meta";
import { bufferConectado } from "./buffer";
import { pedirSync, revisarVivos } from "./publicar";
import { captionDe, elegirDelBanco, idsTiktok, quiere, vista, FB_MAX_ANTICIPO, FB_MIN_ANTICIPO, type Config, type Estado, type Reel } from "./tipos";
import { aISO, aMin, deISO, hueco, repartir } from "./horarios";

export async function guard() {
  if (!(await isAuthed())) return NextResponse.json({ error: "Sesión vencida. Volvé a entrar." }, { status: 401 });
  return null;
}

export function fallo(e: unknown) {
  const msg = e instanceof Error ? e.message : String(e);
  return NextResponse.json({ error: msg }, { status: 400 });
}

/** ¿El reel no está como debería en Meta / en la agenda? */
function necesitaSync(r: Reel, caption: string, cfg: Config, ahora: number) {
  const falta = new Date(r.programado).getTime() - ahora;
  if (falta < 7 * 60e3 || r.ig || r.tk) return false;
  if (r.agenda !== r.programado) return true;
  if (!metaConectado() || r.fb?.estado === "publicado") return false;
  if (r.fb?.para && new Date(r.fb.para).getTime() <= ahora) return false; // ese Facebook ya salió
  const q = quiere(r, "fb", cfg) ? (falta >= FB_MIN_ANTICIPO + 60e3 && falta <= FB_MAX_ANTICIPO ? "programado" : "pendiente") : "nada";
  if (q === "programado") return !(r.fb?.estado === "programado" && r.fb.para === r.programado && r.fb.texto === caption) && r.fb?.estado !== "error";
  if (q === "pendiente") return r.fb?.estado === "programado";
  return !!r.fb;
}

/** Respuesta estándar con todo lo que necesita la web. Con `vivo`, antes consulta a Meta y Buffer. */
export async function respuesta(opts: { vivo?: boolean; ids?: string[] } = {}) {
  limpiarRelojViejo();
  let { estado, captions } = await leerTodo();
  const ahora = Date.now();

  // Reels pendientes sin caption del banco.
  const sinBanco = estado.reels.filter(
    (r) => !r.captionAuto && !r.ig && new Date(r.programado).getTime() > ahora + 60e3 && (estado.config.banco[r.producto]?.length ?? 0) > 0
  );
  if (sinBanco.length) {
    try {
      estado = await cambiar(`Captions del banco para ${sinBanco.length} reel(s)`, (e) => {
        const ids = new Set(sinBanco.map((r) => r.id));
        const objetivo = e.reels.filter((r) => ids.has(r.id) && !r.captionAuto).sort((a, b) => a.programado.localeCompare(b.programado));
        for (const producto of new Set(objetivo.map((r) => r.producto))) {
          const lista = objetivo.filter((r) => r.producto === producto);
          const usados = e.reels.filter((r) => r.producto === producto && r.captionAuto).map((r) => ({ texto: r.captionAuto!, dia: deISO(r.programado).dia }));
          const elegidos = elegirDelBanco(e.config.banco[producto] ?? [], usados, lista.map((r) => ({ dia: deISO(r.programado).dia })));
          lista.forEach((r, i) => elegidos[i] && (r.captionAuto = elegidos[i]));
        }
      });
    } catch (e) {
      console.error("No se pudieron asignar captions del banco", e);
    }
  }

  // Lo que no está como debería (por ejemplo, Claude cambió un caption): se vuelve a sincronizar con Meta.
  await Promise.all(
    estado.reels
      .filter((r) => necesitaSync(r, captionDe(r, captions, estado.config).texto, estado.config, ahora))
      .slice(0, 30)
      .map((r) => pedirSync(r, captionDe(r, captions, estado.config).texto).catch((e) => console.error("pedirSync", e)))
  );

  // Rescate: si un disparo de publicación se perdió, se vuelve a pedir.
  const balde = Math.floor(ahora / 600e3);
  const tkIds = idsTiktok(estado.reels, estado.config);
  await Promise.all(
    estado.reels
      .filter((r) => {
        const T = new Date(r.programado).getTime();
        if (T > ahora - 3 * 60e3 || T < ahora - 24 * 3600e3) return false;
        const faltaIg = quiere(r, "ig", estado.config) && r.ig?.estado !== "publicado" && r.ig?.estado !== "error";
        const faltaTk = bufferConectado() && tkIds.has(r.id) && !r.tk;
        const faltaFb = metaConectado() && quiere(r, "fb", estado.config) && (!r.fb || r.fb.estado === "pendiente");
        if (!faltaIg && !faltaTk && !faltaFb) return false;
        return !r.ig?.fecha || ahora - new Date(r.ig.fecha).getTime() > 3 * 60e3;
      })
      .map((r) => encolar({ id: r.id, paso: "pub", t: r.programado, n: 0 }, undefined, `rescate-${r.id}-${balde}`).catch(() => {}))
  );

  if (opts.vivo) {
    try {
      estado = await revisarVivos(estado, opts.ids ? new Set(opts.ids) : undefined);
    } catch (e) {
      console.error("revisarVivos", e);
    }
  }

  // Videos ya publicados en todas las redes: se borran de Vercel Blob para no ocupar espacio.
  const publicados = vista(estado, captions).filter((r) => r.estadoReel === "publicado" && !r.videoBorrado);
  if (publicados.length) {
    try {
      await borrarVideos(publicados.map((r) => r.url));
      const ids = new Set(publicados.map((r) => r.id));
      estado = await cambiar(`Borrar ${ids.size} video(s) ya publicados`, (e) => {
        for (const r of e.reels) if (ids.has(r.id)) r.videoBorrado = true;
      });
    } catch (e) {
      console.error("No se pudieron borrar videos publicados", e);
    }
  }
  return NextResponse.json({
    config: estado.config,
    reels: vista(estado, captions),
    conexiones: { meta: metaConectado(), tiktok: bufferConectado() },
    revisado: new Date().toISOString(),
    repo: process.env.GITHUB_REPO || "halabejuli/nablash-programador-reels",
  });
}

/** Encola el sync de varios reels (después de programar, mover o cambiar ajustes). */
export async function sincronizar(e: Estado, ids: string[], captions: Record<string, { texto: string }> = {}) {
  await Promise.all(
    e.reels
      .filter((r) => ids.includes(r.id))
      .map((r) => pedirSync(r, captionDe(r, captions as any, e.config).texto).catch((err) => console.error("pedirSync", err)))
  );
}

/** Ids que ya no se pueden mover: se empezaron a publicar o su horario ya pasó. */
export function bloqueados(e: Estado, ahora = Date.now()) {
  const s = new Set<string>();
  for (const r of e.reels) {
    if (r.ig || r.tk || r.fb?.estado === "publicado") s.add(r.id);
    else if (new Date(r.programado).getTime() <= ahora + 6 * 60000) s.add(r.id);
  }
  return s;
}

/** Vuelve a repartir parejo todos los reels pendientes de un día (incluidos los nuevos, al final). */
export function repartirDia(e: Estado, dia: string, fijos: Set<string>, nuevosIds: string[] = []) {
  const delDia = e.reels
    .filter((r) => deISO(r.programado).dia === dia && !fijos.has(r.id) && !nuevosIds.includes(r.id))
    .sort((a, b) => a.programado.localeCompare(b.programado));
  const nuevos = nuevosIds.map((id) => e.reels.find((r) => r.id === id)!).filter(Boolean);
  const todos = [...delDia, ...nuevos];
  const mins = repartir(todos.length, dia, e.config);
  if (!mins) throw new Error("Ese día ya no tiene horario disponible (o hay más reels que minutos). Elegí otro día.");
  todos.forEach((r, i) => (r.programado = aISO(dia, mins[i])));
}

export function enHueco(e: Estado, dia: string, id: string) {
  const ocupados = e.reels.filter((r) => r.id !== id && deISO(r.programado).dia === dia).map((r) => deISO(r.programado).min);
  const m = hueco(dia, ocupados, e.config);
  if (m == null) throw new Error("Ese día no tiene un hueco libre. Elegí otro día o una hora a mano.");
  e.reels.find((r) => r.id === id)!.programado = aISO(dia, m);
}

/** Redes en las que falló un reel (las que se vuelven a intentar al reprogramarlo). */
export function redesFallidas(r: Reel) {
  return { ig: r.ig?.estado === "error", fb: r.fb?.estado === "error", tk: r.tk?.estado === "error" };
}

/**
 * Reprograma reels que fallaron: vuelven a salir SOLO en las redes donde fallaron, en otro día/hora.
 * Lo que ya salió queda como está. Devuelve los ids que hay que sincronizar.
 */
export function reprogramar(e: Estado, ids: string[], dia: string, hora?: string) {
  const ahora = Date.now();
  const fijos = bloqueados(e, ahora);
  const lista = ids.map((id) => e.reels.find((r) => r.id === id)).filter((r): r is Reel => !!r);
  const validos = lista.filter((r) => Object.values(redesFallidas(r)).some(Boolean));
  if (!validos.length) throw new Error("No hay nada que reprogramar: esos reels no tienen redes con error.");
  if (hora && validos.length > 1) throw new Error("La hora a mano es solo para un reel.");
  for (const r of validos) {
    const f = redesFallidas(r);
    // Facebook que ya estaba programado en Meta y su hora pasó: ya salió, no se toca.
    if (!f.fb && r.fb?.estado === "programado" && r.fb.para && new Date(r.fb.para).getTime() <= ahora) r.fb = { ...r.fb, estado: "publicado" };
    r.salen = f;
    if (f.ig) delete r.ig;
    if (f.fb) delete r.fb;
    if (f.tk) delete r.tk;
    delete r.agenda;
  }
  const vIds = validos.map((r) => r.id);
  if (hora) {
    const iso = aISO(dia, aMin(hora));
    if (new Date(iso).getTime() < ahora + 7 * 60e3) throw new Error("Elegí una hora con al menos 7 minutos de margen.");
    validos[0].programado = iso;
  } else if (validos.length === 1) enHueco(e, dia, vIds[0]);
  else repartirDia(e, dia, fijos, vIds);
  return e.reels.filter((r) => vIds.includes(r.id) || (deISO(r.programado).dia === dia && !fijos.has(r.id))).map((r) => r.id);
}
