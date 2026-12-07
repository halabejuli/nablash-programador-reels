import { NextResponse } from "next/server";
import { Receiver } from "@upstash/qstash";
import { leerTodo } from "@/lib/github";
import { dispararPublicador, TICK_URL } from "@/lib/reloj";
import { vista } from "@/lib/tipos";

export const dynamic = "force-dynamic";

const LATIDO = 55 * 60e3;

/** Lo llama QStash cada 3 minutos. Dispara el publicador solo si hay algo para hacer. */
export async function POST(req: Request) {
  const body = await req.text();
  try {
    await new Receiver({
      currentSigningKey: process.env.QSTASH_CURRENT_SIGNING_KEY,
      nextSigningKey: process.env.QSTASH_NEXT_SIGNING_KEY,
      devMode: false,
    }).verify({ signature: req.headers.get("upstash-signature") ?? "", body, url: TICK_URL });
  } catch {
    return NextResponse.json({ error: "firma inválida" }, { status: 401 });
  }

  try {
    const { estado, captions, log } = await leerTodo();
    const ahora = Date.now();
    const pendientes = vista(estado, captions, log).filter(
      (r) => new Date(r.programado).getTime() <= ahora + 60e3 && r.estadoReel !== "publicado" && (log.reels[r.id]?.intentos ?? 0) < 4
    );
    const tkEnviados = Object.values(log.reels).some((l) => l.tk?.estado === "enviado");
    const latidoViejo = !log.ultimaCorrida || ahora - new Date(log.ultimaCorrida).getTime() > LATIDO;
    if (!pendientes.length && !tkEnviados && !latidoViejo) return NextResponse.json({ ok: true, disparado: false });
    await dispararPublicador();
    return NextResponse.json({ ok: true, disparado: true, pendientes: pendientes.length });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
