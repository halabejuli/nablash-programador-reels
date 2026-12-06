import { del } from "@vercel/blob";
import { cambiar, leerTodo } from "@/lib/github";
import { bloqueados, enHueco, fallo, guard, respuesta } from "@/lib/servidor";
import { aISO, aMin } from "@/lib/horarios";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** Editar caption, mover de día/hora. */
export async function PATCH(req: Request, { params }: Ctx) {
  const g = await guard();
  if (g) return g;
  try {
    const { id } = await params;
    const body = (await req.json()) as { caption?: string | null; dia?: string; hora?: string | null };
    const { estado, log } = await leerTodo();
    if (bloqueados(estado, log).has(id) && (body.dia || body.hora)) throw new Error("Ese reel ya se está publicando: no se puede mover.");
    if (log.reels[id]?.ig && body.caption !== undefined) throw new Error("Ese reel ya se publicó: no se puede cambiar el caption.");
    await cambiar(`Editar reel ${id}`, (e) => {
      const r = e.reels.find((x) => x.id === id);
      if (!r) throw new Error("Ese reel ya no existe.");
      if (body.caption !== undefined) {
        if (body.caption && body.caption.trim()) r.captionManual = body.caption;
        else delete r.captionManual;
      }
      if (body.dia) {
        if (body.hora) {
          const iso = aISO(body.dia, aMin(body.hora));
          if (new Date(iso).getTime() < Date.now() + 60000) throw new Error("Esa hora ya pasó.");
          r.programado = iso;
        } else enHueco(e, body.dia, id);
      }
    });
    return await respuesta();
  } catch (e) {
    return fallo(e);
  }
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const g = await guard();
  if (g) return g;
  try {
    const { id } = await params;
    const { estado, log } = await leerTodo();
    const r = estado.reels.find((x) => x.id === id);
    if (!r) return await respuesta();
    const publicado = !!log.reels[id]?.ig;
    await cambiar(
      `Borrar reel ${id}`,
      (e) => {
        e.reels = e.reels.filter((x) => x.id !== id);
      },
      Array.from({ length: r.frames }, (_, i) => ({ path: `frames/${id}-${i}.jpg`, borrar: true }))
    );
    if (!publicado && !log.reels[id]?.borrado) await del(r.url).catch(() => {});
    return await respuesta();
  } catch (e) {
    return fallo(e);
  }
}
