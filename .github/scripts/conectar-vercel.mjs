// Copia las claves de Meta y Buffer (secretos del repo) a las variables de entorno de Vercel
// y vuelve a desplegar la web para que las tome. No imprime ninguna clave.
const V = "https://api.vercel.com";
const T = process.env.VERCEL_TOKEN;
const PROYECTO = "nablash-programador-reels";
if (!T) throw new Error("Falta el secreto VERCEL_TOKEN en el repo.");
const h = { authorization: `Bearer ${T}`, "content-type": "application/json" };
const api = async (path, init = {}) => {
  const r = await fetch(`${V}${path}`, { ...init, headers: h });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Vercel ${r.status} en ${path.split("?")[0]}: ${j.error?.message || ""}`);
  return j;
};

// Buscar en qué team está el proyecto.
let team = "";
const candidatos = new Set([""]);
try {
  const u = (await api("/v2/user")).user ?? {};
  if (u.defaultTeamId) candidatos.add(u.defaultTeamId);
} catch {}
try {
  for (const t of (await api("/v2/teams")).teams ?? []) candidatos.add(t.id);
} catch {}
try {
  // Un token de un solo team: el endpoint de tokens dice a qué team pertenece.
  const t = (await api("/v5/user/tokens/current")).token ?? {};
  for (const sc of t.scopes ?? []) if (sc.teamId) candidatos.add(sc.teamId);
  if (t.teamId) candidatos.add(t.teamId);
} catch {}
let encontrado = false;
for (const id of candidatos) {
  try {
    await api(`/v9/projects/${PROYECTO}${id ? `?teamId=${id}` : ""}`);
    team = id;
    encontrado = true;
    break;
  } catch {}
}
if (!encontrado) throw new Error(`No encontré el proyecto. Probé ${candidatos.size} scopes.`);
const q = team ? `teamId=${team}` : "";
const proyecto = await api(`/v9/projects/${PROYECTO}?${q}`);
console.log(`Proyecto encontrado (${proyecto.id})`);

const claves = {
  META_TOKEN: { v: process.env.META_TOKEN, secreto: true },
  BUFFER_API_KEY: { v: process.env.BUFFER_API_KEY, secreto: true },
  FB_PAGE_ID: { v: process.env.FB_PAGE_ID, secreto: false },
  BUFFER_TIKTOK_CHANNEL: { v: process.env.BUFFER_TIKTOK_CHANNEL, secreto: false },
};
const lote = Object.entries(claves)
  .filter(([, x]) => x.v)
  .map(([key, x]) => ({ key, value: x.v.trim(), type: x.secreto ? "sensitive" : "plain", target: ["production"] }));
await api(`/v10/projects/${proyecto.id}/env?upsert=true&${q}`, { method: "POST", body: JSON.stringify(lote) });
console.log(`Variables cargadas: ${lote.map((x) => x.key).join(", ")}`);
const faltan = Object.keys(claves).filter((k) => !claves[k].v);
if (faltan.length) console.log(`Ojo, faltan en GitHub: ${faltan.join(", ")}`);

// Redeploy del último despliegue de producción.
const deps = (await api(`/v6/deployments?projectId=${proyecto.id}&target=production&limit=1&${q}`)).deployments ?? [];
if (deps[0]) {
  await api(`/v13/deployments?forceNew=1&${q}`, {
    method: "POST",
    body: JSON.stringify({ name: PROYECTO, deploymentId: deps[0].uid, target: "production" }),
  });
  console.log("Redeploy pedido.");
}
