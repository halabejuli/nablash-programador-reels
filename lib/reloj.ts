import "server-only";
// Reloj externo: un schedule de Upstash QStash llama a /api/tick cada 3 minutos.
// GitHub Actions no respeta bien su propio cron (en repos nuevos corre cada varias horas),
// así que el tick dispara el workflow del publicador cuando hay algo para hacer.

export const ORIGEN = process.env.APP_URL || "https://nablash-programador-reels.vercel.app";
export const TICK_URL = `${ORIGEN}/api/tick`;
const QSTASH = process.env.QSTASH_URL || "https://qstash.upstash.io";
const CRON = "*/3 * * * *";
const REPO = process.env.GITHUB_REPO || "halabejuli/nablash-programador-reels";

let revisado = false;

/** Crea el schedule en QStash si todavía no existe. Se llama al abrir la web; es idempotente. */
export async function asegurarReloj() {
  const token = process.env.QSTASH_TOKEN;
  if (revisado || !token) return;
  try {
    const h = { authorization: `Bearer ${token}` };
    const lista = (await (await fetch(`${QSTASH}/v2/schedules`, { headers: h, cache: "no-store" })).json()) as { destination?: string }[];
    if (!Array.isArray(lista)) throw new Error("respuesta inesperada de QStash");
    if (!lista.some((s) => s.destination === TICK_URL)) {
      const r = await fetch(`${QSTASH}/v2/schedules/${TICK_URL}`, {
        method: "POST",
        headers: { ...h, "Upstash-Cron": CRON, "Upstash-Retries": "0" },
        cache: "no-store",
      });
      if (!r.ok) throw new Error(`QStash ${r.status}: ${await r.text()}`);
      console.log("Reloj creado en QStash");
    }
    revisado = true;
  } catch (e) {
    console.error("No se pudo asegurar el reloj de QStash", e);
  }
}

export async function dispararPublicador() {
  const r = await fetch(`https://api.github.com/repos/${REPO}/actions/workflows/publicar.yml/dispatches`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
      accept: "application/vnd.github+json",
      "x-github-api-version": "2022-11-28",
      "content-type": "application/json",
    },
    body: JSON.stringify({ ref: "main" }),
    cache: "no-store",
  });
  if (!r.ok) throw new Error(`GitHub ${r.status}: ${(await r.text()).slice(0, 200)}`);
}
