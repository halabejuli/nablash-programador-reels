import { NextResponse } from "next/server";
import { guard } from "@/lib/servidor";
import { metaConectado, metaSalud } from "@/lib/meta";
import { bufferConectado, bufferSalud } from "@/lib/buffer";

export const dynamic = "force-dynamic";

/** Prueba en vivo las conexiones con Meta y Buffer. */
export async function GET() {
  const g = await guard();
  if (g) return g;
  const [meta, tiktok] = await Promise.all([
    metaConectado() ? metaSalud() : Promise.resolve({ ok: false, error: "Falta conectar Meta" }),
    bufferConectado() ? bufferSalud() : Promise.resolve({ ok: false, error: "Falta conectar Buffer" }),
  ]);
  return NextResponse.json({ meta, tiktok, agenda: !!process.env.QSTASH_TOKEN });
}
