// Reparto de horarios. Argentina no tiene horario de verano: siempre UTC-3.
import type { Config } from "./tipos";

const OFFSET_MIN = -180; // Buenos Aires

export const aMin = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};
export const aHHMM = (min: number) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;

/** "2026-12-08" + minutos del día (hora Argentina) → ISO UTC */
export function aISO(dia: string, min: number) {
  const [y, mo, d] = dia.split("-").map(Number);
  return new Date(Date.UTC(y, mo - 1, d, 0, min - OFFSET_MIN)).toISOString();
}

/** ISO UTC → { dia, min } en hora Argentina */
export function deISO(iso: string) {
  const t = new Date(new Date(iso).getTime() + OFFSET_MIN * 60000);
  const dia = t.toISOString().slice(0, 10);
  return { dia, min: t.getUTCHours() * 60 + t.getUTCMinutes() };
}

export const hoyAR = (ahora = Date.now()) => deISO(new Date(ahora).toISOString());

/** Ventana disponible de un día: si es hoy, arranca 10 minutos después de ahora. */
export function ventana(dia: string, cfg: Config, ahora = Date.now()) {
  let ini = aMin(cfg.inicio);
  const fin = aMin(cfg.fin);
  const hoy = hoyAR(ahora);
  if (dia < hoy.dia) return null;
  if (dia === hoy.dia) ini = Math.max(ini, hoy.min + 10);
  return fin - ini >= 1 ? { ini, fin } : null;
}

/**
 * Reparte n reels en la ventana del día: cada uno en el centro de su tramo,
 * con un corrimiento al azar de hasta ±25% del intervalo si `variacion` está prendido.
 * Devuelve minutos del día, en orden y sin repetir.
 */
export function repartir(n: number, dia: string, cfg: Config, ahora = Date.now(), rnd = Math.random): number[] | null {
  const v = ventana(dia, cfg, ahora);
  if (!v || n <= 0) return v ? [] : null;
  const largo = v.fin - v.ini;
  if (n > largo) return null; // más reels que minutos
  const paso = largo / n;
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const jitter = cfg.variacion && n > 1 ? (rnd() - 0.5) * paso * 0.5 : 0;
    let m = Math.round(v.ini + paso * (i + 0.5) + jitter);
    m = Math.min(Math.max(m, v.ini), v.fin);
    if (out.length && m <= out[out.length - 1]) m = out[out.length - 1] + 1;
    out.push(m);
  }
  // Si el último se pasó del final, corremos hacia atrás.
  for (let i = out.length - 1; i >= 0 && out[i] > v.fin - (out.length - 1 - i); i--) out[i] = v.fin - (out.length - 1 - i);
  return out;
}

/** Para un reel suelto: el centro del hueco libre más grande del día. */
export function hueco(dia: string, ocupados: number[], cfg: Config, ahora = Date.now()): number | null {
  const v = ventana(dia, cfg, ahora);
  if (!v) return null;
  const pts = ocupados.filter((m) => m >= v.ini && m <= v.fin).sort((a, b) => a - b);
  if (!pts.length) return Math.round((v.ini + v.fin) / 2);
  // score = distancia mínima que queda al reel nuevo. En un hueco del medio va al centro (g/2);
  // en los bordes va pegado al inicio o al final de la ventana (g).
  let best = { score: pts[0] - v.ini, mid: v.ini };
  for (let i = 0; i < pts.length - 1; i++) {
    const g = (pts[i + 1] - pts[i]) / 2;
    if (g > best.score) best = { score: g, mid: Math.round((pts[i] + pts[i + 1]) / 2) };
  }
  const ultimo = v.fin - pts[pts.length - 1];
  if (ultimo > best.score) best = { score: ultimo, mid: v.fin };
  if (best.score < 1) return null;
  return best.mid;
}

export function etiquetaDia(dia: string, ahora = Date.now()) {
  const hoy = hoyAR(ahora).dia;
  const man = deISO(new Date(new Date(aISO(hoy, 0)).getTime() + 86400000 + 3 * 3600000).toISOString()).dia;
  const [y, m, d] = dia.split("-").map(Number);
  const f = new Date(Date.UTC(y, m - 1, d, 12));
  const nombre = f.toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  if (dia === hoy) return `Hoy · ${nombre}`;
  if (dia === man) return `Mañana · ${nombre}`;
  return nombre.charAt(0).toUpperCase() + nombre.slice(1);
}

export function sumarDias(dia: string, n: number) {
  const [y, m, d] = dia.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}
