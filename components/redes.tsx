"use client";
import { AlertTriangle, Check, CircleDashed, Clock3, Loader2 } from "lucide-react";
import type { EstadoRed, RedVista, ReelVista } from "@/lib/tipos";
import { aHHMM, deISO } from "@/lib/horarios";

export function IconIG({ className = "size-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}
export function IconFB({ className = "size-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden>
      <path d="M13.5 21v-7.5h2.6l.4-3h-3V8.6c0-.9.3-1.5 1.5-1.5h1.6V4.4c-.3 0-1.2-.1-2.3-.1-2.3 0-3.8 1.4-3.8 3.9v2.3H8v3h2.5V21h3z" />
    </svg>
  );
}
export function IconTK({ className = "size-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden>
      <path d="M16.6 3c.3 2.1 1.6 3.6 3.9 3.8v2.9c-1.4.1-2.7-.3-3.9-1v6.1c0 3.6-2.6 6.2-6 6.2S4.5 18.5 4.5 15.2c0-3.6 3-6.2 6.7-5.8v3c-1.8-.4-3.6.8-3.6 2.8 0 1.6 1.2 2.9 2.9 2.9 1.8 0 3-1.3 3-3.3V3h3.1z" />
    </svg>
  );
}

export const REDES = [
  { k: "ig", nombre: "Instagram", Icon: IconIG },
  { k: "fb", nombre: "Facebook", Icon: IconFB },
  { k: "tk", nombre: "TikTok", Icon: IconTK },
] as const;

/** Clases de color por estado. */
export const COLOR: Record<EstadoRed, string> = {
  omitida: "bg-arena/50 text-niebla",
  programando: "bg-arena text-pizarra",
  en_cola: "bg-white text-petroleo ring-1 ring-niebla/40",
  programado: "bg-petroleo text-crema",
  publicando: "bg-durazno text-petroleo",
  publicado: "bg-emerald-700 text-white",
  error: "bg-terracota text-crema",
};

export function textoRed(k: "ig" | "fb" | "tk", v: RedVista, r: ReelVista) {
  const hora = aHHMM(deISO(r.programado).min);
  switch (v.estado) {
    case "omitida":
      return k === "tk" ? "No va (ya hay 15 ese día)" : "Apagado en Ajustes";
    case "programando":
      return k === "fb" ? "Programando en Meta…" : "Agendando…";
    case "programado":
      return "Programado en Meta";
    case "en_cola":
      return k === "fb" ? `Se sube a las ${hora}` : k === "tk" ? `Sale a las ${hora} vía Buffer` : `Sale a las ${hora} en punto`;
    case "publicando":
      return k === "tk" ? "Buffer lo está subiendo…" : "Publicando…";
    case "publicado":
      return "Publicado";
    case "error":
      return v.error || "Error";
  }
}

export function IconoEstado({ e, className = "size-3" }: { e: EstadoRed; className?: string }) {
  if (e === "publicado" || e === "programado") return <Check className={className} strokeWidth={3} />;
  if (e === "error") return <AlertTriangle className={className} />;
  if (e === "programando" || e === "publicando") return <Loader2 className={`${className} animate-spin`} />;
  if (e === "en_cola") return <Clock3 className={className} />;
  return <CircleDashed className={className} />;
}

/** Tres puntitos con los íconos de las redes, coloreados por estado real. */
export function Puntos({ r, size = "sm" }: { r: ReelVista; size?: "sm" | "md" }) {
  const s = size === "sm" ? "size-[18px]" : "size-6";
  const i = size === "sm" ? "size-[11px]" : "size-3.5";
  return (
    <div className="flex items-center gap-0.5">
      {REDES.map(({ k, nombre, Icon }) => {
        const v = r.redes[k];
        if (v.estado === "omitida") return null;
        return (
          <span key={k} title={`${nombre}: ${textoRed(k, v, r)}`} className={`grid ${s} place-items-center rounded-full ${COLOR[v.estado]} ${v.estado === "publicando" ? "animate-pulse" : ""}`}>
            <Icon className={i} />
          </span>
        );
      })}
    </div>
  );
}

export const ESTADO_REEL: Record<ReelVista["estadoReel"], { label: string; cls: string }> = {
  programando: { label: "Programando…", cls: "bg-arena text-pizarra" },
  programado: { label: "Programado", cls: "bg-petroleo text-crema" },
  publicando: { label: "Publicando", cls: "bg-durazno text-petroleo" },
  publicado: { label: "Publicado", cls: "bg-emerald-700 text-white" },
  parcial: { label: "Falta una red", cls: "bg-terracota text-crema" },
  error: { label: "Error", cls: "bg-terracota text-crema" },
};

export function BadgeReel({ r }: { r: ReelVista }) {
  const x = ESTADO_REEL[r.estadoReel];
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${x.cls}`}>{x.label}</span>;
}

export const thumbDe = (r: ReelVista, repo: string) => (r.frames ? `https://raw.githubusercontent.com/${repo}/datos/frames/${r.id}-0.jpg` : "");
