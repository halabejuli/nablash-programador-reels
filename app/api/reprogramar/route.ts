import { cambiar, leerTodo } from "@/lib/github";
import { fallo, guard, reprogramar, respuesta, sincronizar } from "@/lib/servidor";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Reprograma reels que fallaron, solo en las redes donde fallaron. */
export async function POST(req: Request) {
  const g = await guard();
  if (g) return g;
  try {
    const { ids, dia, hora } = (await req.json()) as { ids: string[]; dia: string; hora?: string };
    if (!ids?.length) throw new Error("No hay reels para reprogramar.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dia)) throw new Error("Elegí un día.");
    const { captions } = await leerTodo();
    let aSync: string[] = [];
    const nuevo = await cambiar(`Reprogramar ${ids.length} reel(s) para ${dia}`, (e) => {
      aSync = reprogramar(e, ids, dia, hora || undefined);
    });
    await sincronizar(nuevo, aSync, captions);
    return await respuesta();
  } catch (e) {
    return fallo(e);
  }
}
