import { cambiar, leerTodo } from "@/lib/github";
import { bloqueados, enHueco, fallo, guard, repartirDia, respuesta } from "@/lib/servidor";
import { aISO, aMin } from "@/lib/horarios";
import type { Reel } from "@/lib/tipos";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

type Entrada = { id: string; nombre: string; url: string; size: number; producto: string; palabra: string; frames: string[] };

export async function POST(req: Request) {
  const g = await guard();
  if (g) return g;
  try {
    const { dia, hora, reels } = (await req.json()) as { dia: string; hora?: string; reels: Entrada[] };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dia)) throw new Error("Elegí un día.");
    if (!reels?.length) throw new Error("No hay reels para programar.");
    if (hora && reels.length > 1) throw new Error("La hora a mano es solo para un reel suelto.");

    const { estado, log } = await leerTodo();
    const fijos = bloqueados(estado, log);
    const extra = reels.flatMap((r) =>
      r.frames.slice(0, 4).map((b64, i) => ({ path: `frames/${r.id}-${i}.jpg`, base64: b64.replace(/^data:image\/\w+;base64,/, "") }))
    );

    await cambiar(
      `Programar ${reels.length} reel(s) para ${dia}`,
      (e) => {
        const ahora = new Date().toISOString();
        const nuevos: Reel[] = reels.map((r) => ({
          id: r.id,
          nombre: r.nombre,
          url: r.url,
          size: r.size,
          producto: r.producto,
          palabra: r.palabra,
          programado: ahora,
          frames: Math.min(r.frames.length, 4),
          creado: ahora,
        }));
        e.reels = e.reels.filter((x) => !nuevos.some((n) => n.id === x.id)).concat(nuevos);
        if (hora) {
          const iso = aISO(dia, aMin(hora));
          if (new Date(iso).getTime() < Date.now() + 60000) throw new Error("Esa hora ya pasó.");
          nuevos[0].programado = iso;
        } else if (nuevos.length === 1) {
          // Reel suelto: va al hueco más grande del día sin mover a los demás.
          enHueco(e, dia, nuevos[0].id);
        } else {
          repartirDia(e, dia, fijos, nuevos.map((n) => n.id));
        }
      },
      extra
    );
    return await respuesta();
  } catch (e) {
    return fallo(e);
  }
}
