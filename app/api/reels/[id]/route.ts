import { borrarVideos } from "@/lib/videos";
import { cambiar, leerTodo } from "@/lib/github";
import { bloqueados, enHueco, fallo, guard, respuesta, sincronizar } from "@/lib/servidor";
import { aISO, aMin } from "@/lib/horarios";
import { fbBorrar, metaConectado } from "@/lib/meta";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

type Ctx = { params: Promise<{ id: string }> };

/** Editar caption, mover de día/hora, o reintentar Facebook. */
export async function PATCH(req: Request, { params }: Ctx) {
  const g = await guard();
  if (g) return g;
  try {
    const { id } = await params;
    const body = (await req.json()) as { caption?: string | null; dia?: string; hora?: string | null; reintentar?: boolean };
    const { estado, captions } = await leerTodo();
    if (bloqueados(estado).has(id) && (body.dia || body.caption !== undefined))
      throw new Error("Ese reel ya se está publicando (o le faltan menos de 6 minutos): no se puede cambiar.");
    const nuevo = await cambiar(`Editar reel ${id}`, (e) => {
      const r = e.reels.find((x) => x.id === id);
      if (!r) throw new Error("Ese reel ya no existe.");
      if (body.caption !== undefined) {
        if (body.caption && body.caption.trim()) r.captionManual = body.caption;
        else delete r.captionManual;
      }
      if (body.dia) {
        if (body.hora) {
          const iso = aISO(body.dia, aMin(body.hora));
          if (new Date(iso).getTime() < Date.now() + 7 * 60000) throw new Error("Elegí una hora con al menos 7 minutos de margen.");
          r.programado = iso;
        } else enHueco(e, body.dia, id);
      }
      if (body.reintentar && r.fb?.estado === "error") delete r.fb;
    });
    await sincronizar(nuevo, [id], captions);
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
    const { estado } = await leerTodo();
    const r = estado.reels.find((x) => x.id === id);
    if (!r) return await respuesta();
    // Si estaba programado en Facebook, se saca de Meta (lo ya publicado no se toca).
    if (metaConectado() && r.fb?.videoId && r.fb.estado !== "publicado") await fbBorrar(r.fb.videoId);
    const publicado = r.ig?.estado === "publicado" || r.fb?.estado === "publicado" || !!r.tk;
    await cambiar(
      `Borrar reel ${id}`,
      (e) => {
        e.reels = e.reels.filter((x) => x.id !== id);
      },
      Array.from({ length: r.frames }, (_, i) => ({ path: `frames/${id}-${i}.jpg`, borrar: true }))
    );
    if (!publicado && !r.videoBorrado) await borrarVideos([r.url]).catch(() => {});
    return await respuesta();
  } catch (e) {
    return fallo(e);
  }
}
