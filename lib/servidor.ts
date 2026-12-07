import "server-only";
import { NextResponse } from "next/server";
import { isAuthed } from "./auth";
import { del } from "@vercel/blob";
import { cambiar, leerTodo } from "./github";
import { asegurarReloj } from "./reloj";
import { Estado, LogFile, elegirDelBanco, vista } from "./tipos";
import { aISO, deISO, hueco, repartir } from "./horarios";

export async function guard() {
  if (!(await isAuthed())) return NextResponse.json({ error: "Sesión vencida. Volvé a entrar." }, { status: 401 });
  return null;
}

export function fallo(e: unknown) {
  const msg = e instanceof Error ? e.message : String(e);
  return NextResponse.json({ error: msg }, { status: 400 });
}

/** Respuesta estándar con todo lo que necesita la web. */
export async function respuesta() {
  await asegurarReloj();
  let { estado, captions, log } = await leerTodo();
  // Reels pendientes sin caption del banco (programados antes de que existiera, o de un producto que recién tiene banco).
  const sinBanco = estado.reels.filter(
    (r) => !r.captionAuto && !log.reels[r.id]?.ig && new Date(r.programado).getTime() > Date.now() + 60e3 && (estado.config.banco[r.producto]?.length ?? 0) > 0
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

  // Videos ya publicados en todas las redes: se borran de Vercel Blob para no ocupar espacio.
  const publicados = vista(estado, captions, log).filter((r) => r.estadoReel === "publicado" && !r.videoBorrado);
  if (publicados.length) {
    try {
      await del(publicados.map((r) => r.url));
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
    reels: vista(estado, captions, log),
    ultimaCorrida: log.ultimaCorrida ?? null,
    aviso: log.aviso ?? null,
    repo: process.env.GITHUB_REPO || "halabejuli/nablash-programador-reels",
  });
}

/** Ids que ya no se pueden mover: se empezaron a publicar o su horario ya pasó. */
export function bloqueados(e: Estado, log: LogFile, ahora = Date.now()) {
  const s = new Set<string>();
  for (const r of e.reels) {
    if (log.reels[r.id]?.ig || log.reels[r.id]?.fb || log.reels[r.id]?.tk) s.add(r.id);
    else if (new Date(r.programado).getTime() <= ahora + 2 * 60000) s.add(r.id);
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
