import { cambiar, leerTodo } from "@/lib/github";
import { bloqueados, fallo, guard, repartirDia, respuesta, sincronizar } from "@/lib/servidor";
import { deISO } from "@/lib/horarios";

export const dynamic = "force-dynamic";

/** Volver a repartir parejo los reels pendientes de un día. */
export async function POST(req: Request) {
  const g = await guard();
  if (g) return g;
  try {
    const { dia } = (await req.json()) as { dia: string };
    const { estado, captions } = await leerTodo();
    const fijos = bloqueados(estado);
    const nuevo = await cambiar(`Repartir ${dia}`, (e) => repartirDia(e, dia, fijos));
    await sincronizar(nuevo, nuevo.reels.filter((r) => deISO(r.programado).dia === dia && !fijos.has(r.id)).map((r) => r.id), captions);
    return await respuesta();
  } catch (e) {
    return fallo(e);
  }
}
