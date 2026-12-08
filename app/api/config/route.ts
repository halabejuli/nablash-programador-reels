import { cambiar, leerTodo } from "@/lib/github";
import { bloqueados, fallo, guard, respuesta, sincronizar } from "@/lib/servidor";
import { aMin } from "@/lib/horarios";
import { normalizeConfig, type Config } from "@/lib/tipos";

export const dynamic = "force-dynamic";

export async function PUT(req: Request) {
  const g = await guard();
  if (g) return g;
  try {
    const { config } = (await req.json()) as { config: Config };
    const c = normalizeConfig(config);
    if (aMin(c.fin) - aMin(c.inicio) < 60) throw new Error("La ventana de publicación tiene que durar al menos una hora.");
    if (!c.productos.length) throw new Error("Cargá al menos un producto.");
    const nuevo = await cambiar("Ajustes", (e) => {
      e.config = c;
    });
    // Si cambió Facebook o el caption de respaldo, cada reel pendiente se vuelve a acomodar en Meta.
    const { captions } = await leerTodo();
    const fijos = bloqueados(nuevo);
    await sincronizar(nuevo, nuevo.reels.filter((r) => !fijos.has(r.id)).map((r) => r.id), captions);
    return await respuesta();
  } catch (e) {
    return fallo(e);
  }
}
