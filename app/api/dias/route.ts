import { cambiar, leerTodo } from "@/lib/github";
import { bloqueados, fallo, guard, repartirDia, respuesta } from "@/lib/servidor";

export const dynamic = "force-dynamic";

/** Volver a repartir parejo los reels pendientes de un día. */
export async function POST(req: Request) {
  const g = await guard();
  if (g) return g;
  try {
    const { dia } = (await req.json()) as { dia: string };
    const { estado, log } = await leerTodo();
    const fijos = bloqueados(estado, log);
    await cambiar(`Repartir ${dia}`, (e) => repartirDia(e, dia, fijos));
    return await respuesta();
  } catch (e) {
    return fallo(e);
  }
}
