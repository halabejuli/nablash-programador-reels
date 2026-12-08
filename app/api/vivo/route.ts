import { fallo, guard, respuesta } from "@/lib/servidor";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** Igual que /api/estado, pero antes le pregunta a Meta y Buffer cómo está cada reel. ?ids=a,b fuerza revisar esos. */
export async function GET(req: Request) {
  const g = await guard();
  if (g) return g;
  try {
    const ids = new URL(req.url).searchParams.get("ids");
    return await respuesta({ vivo: true, ids: ids ? ids.split(",").filter(Boolean) : undefined });
  } catch (e) {
    return fallo(e);
  }
}
