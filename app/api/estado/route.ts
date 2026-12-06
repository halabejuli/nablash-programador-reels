import { fallo, guard, respuesta } from "@/lib/servidor";

export const dynamic = "force-dynamic";

export async function GET() {
  const g = await guard();
  if (g) return g;
  try {
    return await respuesta();
  } catch (e) {
    return fallo(e);
  }
}
