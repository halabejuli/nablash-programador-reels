import { NextResponse } from "next/server";
import { Receiver } from "@upstash/qstash";
import { EVENTO_URL, type Evento } from "@/lib/agenda";
import { prep, pub, sync } from "@/lib/publicar";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Lo llama QStash en el minuto exacto de cada paso de cada reel. */
export async function POST(req: Request) {
  const body = await req.text();
  try {
    await new Receiver({
      currentSigningKey: process.env.QSTASH_CURRENT_SIGNING_KEY!,
      nextSigningKey: process.env.QSTASH_NEXT_SIGNING_KEY!,
    }).verify({ signature: req.headers.get("upstash-signature") ?? "", body, url: EVENTO_URL });
  } catch {
    return NextResponse.json({ error: "firma inválida" }, { status: 401 });
  }
  try {
    const ev = JSON.parse(body) as Evento;
    if (ev.paso === "sync") await sync(ev.id);
    else if (ev.paso === "prep") await prep(ev);
    else if (ev.paso === "pub") await pub(ev);
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error(e);
    // 500 → QStash reintenta solo.
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
