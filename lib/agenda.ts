import "server-only";
// Agenda de disparos puntuales con Upstash QStash: cada reel tiene su mensaje para el minuto exacto.
// Sin relojes "cada X minutos": QStash llama a /api/evento justo cuando toca.

export const ORIGEN = process.env.APP_URL || "https://nablash-programador-reels.vercel.app";
export const EVENTO_URL = `${ORIGEN}/api/evento`;
const QSTASH = process.env.QSTASH_URL || "https://qstash.upstash.io";
const MAX_DEMORA = 6 * 86400; // QStash gratis acepta hasta 7 días de demora

export type Paso = "sync" | "prep" | "pub";
export type Evento = { id: string; paso: Paso; t?: string; n?: number };

/** Encola un evento. `cuando` = momento en que tiene que llegar (si es más de 6 días, llega antes y se vuelve a encolar). */
export async function encolar(ev: Evento, cuando?: Date, dedup?: string) {
  const token = process.env.QSTASH_TOKEN;
  if (!token) throw new Error("Falta QSTASH_TOKEN en Vercel.");
  const h: Record<string, string> = {
    authorization: `Bearer ${token}`,
    "content-type": "application/json",
    "Upstash-Retries": "3",
    "Upstash-Flow-Control-Key": ev.paso === "sync" ? "nablash-sync" : "nablash-pub",
    "Upstash-Flow-Control-Value": ev.paso === "sync" ? "parallelism=2" : "parallelism=1",
  };
  if (cuando) {
    const s = Math.min(Math.floor(cuando.getTime() / 1000), Math.floor(Date.now() / 1000) + MAX_DEMORA);
    if (s > Date.now() / 1000 + 1) h["Upstash-Not-Before"] = String(s);
  }
  if (dedup) h["Upstash-Deduplication-Id"] = dedup.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 200);
  const r = await fetch(`${QSTASH}/v2/publish/${EVENTO_URL}`, { method: "POST", headers: h, body: JSON.stringify(ev), cache: "no-store" });
  if (!r.ok) throw new Error(`QStash ${r.status}: ${(await r.text()).slice(0, 200)}`);
}

let limpio = false;
/** Borra el reloj viejo de "cada 3 minutos" (ya no se usa). */
export async function limpiarRelojViejo() {
  const token = process.env.QSTASH_TOKEN;
  if (limpio || !token) return;
  try {
    const h = { authorization: `Bearer ${token}` };
    const lista = (await (await fetch(`${QSTASH}/v2/schedules`, { headers: h, cache: "no-store" })).json()) as { scheduleId: string; destination?: string }[];
    for (const s of Array.isArray(lista) ? lista : [])
      if (s.destination?.endsWith("/api/tick")) await fetch(`${QSTASH}/v2/schedules/${s.scheduleId}`, { method: "DELETE", headers: h, cache: "no-store" });
    limpio = true;
  } catch (e) {
    console.error("No se pudo limpiar el reloj viejo", e);
  }
}

/** Hash corto para deduplicar mensajes. */
export function hashCorto(s: string) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}
