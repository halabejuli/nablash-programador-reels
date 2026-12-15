"use client";
import { useEffect, useState } from "react";
import { CalendarClock, ExternalLink, Loader2, RotateCcw, ShieldCheck, Trash2, X } from "lucide-react";
import { useStore } from "./store";
import { Btn } from "./ui";
import { BadgeReel, COLOR, IconoEstado, REDES, textoRed, thumbDe } from "./redes";
import { aHHMM, deISO, etiquetaDia, hoyAR, sumarDias } from "@/lib/horarios";
import { bloqueado, type ReelVista } from "@/lib/tipos";

const ORIGEN: Record<ReelVista["captionOrigen"], string> = {
  manual: "Editado a mano",
  claude: "Escrito por Claude",
  banco: "Del banco de captions",
  respaldo: "Caption de respaldo",
};

export function Detalle({ id, onClose }: { id: string; onClose: () => void }) {
  const { reels, repo, call, verificar, revisado } = useStore();
  const r = reels.find((x) => x.id === id);
  const [caption, setCaption] = useState(r?.caption ?? "");
  const [editando, setEditando] = useState(false);
  const [dia, setDia] = useState(r ? deISO(r.programado).dia : "");
  const [hora, setHora] = useState(r ? aHHMM(deISO(r.programado).min) : "");
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");
  const [verificando, setVerificando] = useState(true);
  const [confirmar, setConfirmar] = useState(false);
  const [reDia, setReDia] = useState(sumarDias(hoyAR().dia, 1));
  const [reHora, setReHora] = useState("12:00");

  useEffect(() => {
    setVerificando(true);
    verificar([id]).finally(() => setVerificando(false));
  }, [id, verificar]);
  useEffect(() => {
    if (!r) return;
    if (!editando) setCaption(r.caption);
    setDia(deISO(r.programado).dia);
    setHora(aHHMM(deISO(r.programado).min));
  }, [r?.caption, r?.programado]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);

  if (!r) return null;
  const fijo = bloqueado(r);
  const fallidas = REDES.filter(({ k }) => r.redes[k].estado === "error");
  const { min } = deISO(r.programado);

  const accion = async (k: string, fn: () => Promise<string>) => {
    setBusy(k);
    setMsg("");
    const e = await fn();
    setBusy("");
    setMsg(e);
    return e;
  };

  return (
    <>
      <div className="fixed inset-0 z-40 bg-petroleo/25 backdrop-blur-[1px] md:bg-transparent md:backdrop-blur-none" onClick={onClose} />
      <aside className="fixed inset-y-0 right-0 z-50 flex w-full max-w-[440px] flex-col border-l border-niebla/25 bg-crema shadow-[-20px_0_60px_-30px_rgba(41,61,66,.5)]">
        <header className="flex items-start justify-between gap-3 border-b border-niebla/20 px-5 py-4">
          <div>
            <div className="text-xs font-semibold text-pizarra">{etiquetaDia(deISO(r.programado).dia)}</div>
            <div className="mt-0.5 flex items-center gap-2">
              <span className="text-2xl font-bold">{aHHMM(min)}</span>
              <BadgeReel r={r} />
            </div>
          </div>
          <button onClick={onClose} className="grid size-9 place-items-center rounded-lg hover:bg-arena" aria-label="Cerrar">
            <X className="size-5" />
          </button>
        </header>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
          <div className="flex gap-4">
            <div className="w-[132px] shrink-0 overflow-hidden rounded-xl bg-petroleo">
              {!r.videoBorrado ? (
                <video src={r.url} poster={thumbDe(r, repo)} controls playsInline preload="none" className="aspect-[9/16] w-full object-cover" />
              ) : (
                <img src={thumbDe(r, repo)} alt="" className="aspect-[9/16] w-full object-cover" />
              )}
            </div>
            <div className="min-w-0 flex-1 space-y-2 text-sm">
              <div className="truncate font-semibold" title={r.nombre}>
                {r.nombre}
              </div>
              <div className="text-pizarra">
                {r.producto} · comentan <b>{r.palabra}</b>
              </div>
            </div>
          </div>

          <section>
            <div className="mb-2 flex items-center justify-between">
              <span className="nb-label">Estado real</span>
              <span className="flex items-center gap-1 text-[11px] text-pizarra">
                {verificando ? (
                  <>
                    <Loader2 className="size-3 animate-spin" /> Consultando a Meta…
                  </>
                ) : (
                  <>
                    <ShieldCheck className="size-3.5 text-emerald-700" /> Verificado {revisado ? new Date(revisado).toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", second: "2-digit" }) : ""}
                  </>
                )}
              </span>
            </div>
            <div className="divide-y divide-niebla/15 overflow-hidden rounded-xl border border-niebla/25 bg-white/80">
              {REDES.map(({ k, nombre, Icon }) => {
                const v = r.redes[k];
                return (
                  <div key={k} className="flex items-center gap-3 px-3.5 py-3">
                    <span className={`grid size-8 shrink-0 place-items-center rounded-full ${COLOR[v.estado]}`}>
                      <Icon className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold">{nombre}</div>
                      <div className={`flex items-center gap-1 text-xs ${v.estado === "error" ? "text-terracota" : "text-pizarra"}`}>
                        <IconoEstado e={v.estado} /> <span className="truncate" title={textoRed(k, v, r)}>{textoRed(k, v, r)}</span>
                      </div>
                    </div>
                    {v.link && (
                      <a href={v.link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold text-terracota hover:underline">
                        Ver <ExternalLink className="size-3" />
                      </a>
                    )}
                    {k === "fb" && v.estado === "error" && !fijo && (
                      <button
                        onClick={() => accion("reintentar", () => call("PATCH", `/api/reels/${r.id}`, { reintentar: true }))}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-petroleo hover:underline"
                      >
                        <RotateCcw className="size-3" /> Reintentar
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
            {r.redes.ig.estado === "en_cola" && (
              <p className="mt-2 text-[11px] leading-relaxed text-pizarra">
                Instagram no deja programar desde afuera de sus apps: 5 minutos antes se sube el video y se publica en el minuto exacto.
              </p>
            )}
          </section>

          <section>
            <div className="mb-2 flex items-center justify-between">
              <span className="nb-label">Caption</span>
              <span className="text-[11px] text-pizarra">{ORIGEN[r.captionOrigen]}</span>
            </div>
            <textarea
              value={caption}
              disabled={fijo}
              onChange={(e) => {
                setCaption(e.target.value);
                setEditando(true);
              }}
              rows={7}
              className="w-full rounded-xl border border-niebla/30 bg-white p-3 text-sm leading-relaxed disabled:bg-arena/40"
            />
            {editando && !fijo && (
              <div className="mt-2 flex gap-2">
                <Btn
                  disabled={!!busy}
                  onClick={async () => {
                    const e = await accion("caption", () => call("PATCH", `/api/reels/${r.id}`, { caption }));
                    if (!e) setEditando(false);
                  }}
                >
                  {busy === "caption" && <Loader2 className="size-4 animate-spin" />} Guardar caption
                </Btn>
                <Btn
                  variant="ghost"
                  onClick={() => {
                    setCaption(r.caption);
                    setEditando(false);
                  }}
                >
                  Cancelar
                </Btn>
              </div>
            )}
            {r.captionOrigen === "manual" && !editando && !fijo && (
              <button onClick={() => accion("caption", () => call("PATCH", `/api/reels/${r.id}`, { caption: null }))} className="mt-1 text-xs text-pizarra underline">
                Volver al caption automático
              </button>
            )}
          </section>

          {!fijo && (
            <section>
              <span className="nb-label">Mover</span>
              <div className="mt-2 flex gap-2">
                <input type="date" value={dia} min={hoyAR().dia} onChange={(e) => setDia(e.target.value)} className="h-10 min-w-0 flex-1 rounded-lg border border-niebla/30 bg-white px-3 text-sm" />
                <input type="time" value={hora} onChange={(e) => setHora(e.target.value)} className="h-10 w-28 rounded-lg border border-niebla/30 bg-white px-3 text-sm" />
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                <Btn disabled={!!busy} onClick={() => accion("mover", () => call("PATCH", `/api/reels/${r.id}`, { dia, hora }))}>
                  {busy === "mover" ? <Loader2 className="size-4 animate-spin" /> : <CalendarClock className="size-4" />} Mover a esa hora
                </Btn>
                <Btn variant="ghost" disabled={!!busy} onClick={() => accion("mover", () => call("PATCH", `/api/reels/${r.id}`, { dia }))}>
                  Al hueco libre del día
                </Btn>
              </div>
              <p className="mt-1.5 text-[11px] text-pizarra">Si estaba programado en Facebook, se reprograma solo en Meta.</p>
            </section>
          )}
          {fijo && fallidas.length > 0 && (
            <section className="rounded-xl border border-terracota/30 bg-durazno/15 p-3.5">
              <span className="nb-label">Reprogramar</span>
              <p className="mt-1 text-xs text-pizarra">
                Vuelve a salir solo en <b>{fallidas.map((x) => x.nombre).join(" y ")}</b>, donde falló. Lo que ya salió no se repite.
              </p>
              <div className="mt-2 flex gap-2">
                <input type="date" value={reDia} min={hoyAR().dia} onChange={(e) => setReDia(e.target.value)} className="h-10 min-w-0 flex-1 rounded-lg border border-niebla/30 bg-white px-3 text-sm" />
                <input type="time" value={reHora} onChange={(e) => setReHora(e.target.value)} className="h-10 w-28 rounded-lg border border-niebla/30 bg-white px-3 text-sm" />
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                <Btn disabled={!!busy} onClick={() => accion("repro", () => call("POST", "/api/reprogramar", { ids: [r.id], dia: reDia, hora: reHora }))}>
                  {busy === "repro" ? <Loader2 className="size-4 animate-spin" /> : <RotateCcw className="size-4" />} Reprogramar a esa hora
                </Btn>
                <Btn variant="ghost" disabled={!!busy} onClick={() => accion("repro", () => call("POST", "/api/reprogramar", { ids: [r.id], dia: reDia }))}>
                  Al hueco libre del día
                </Btn>
              </div>
            </section>
          )}
          {msg && <p className="rounded-lg bg-durazno/25 px-3 py-2 text-sm text-terracota">{msg}</p>}
        </div>

        <footer className="border-t border-niebla/20 px-5 py-3">
          {confirmar ? (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="flex-1">{fijo ? "Se saca de la web (lo publicado queda en las redes)." : "Se borra y se saca de Facebook."}</span>
              <Btn
                variant="accent"
                disabled={!!busy}
                onClick={async () => {
                  const e = await accion("borrar", () => call("DELETE", `/api/reels/${r.id}`));
                  if (!e) onClose();
                }}
              >
                {busy === "borrar" && <Loader2 className="size-4 animate-spin" />} Borrar
              </Btn>
              <Btn variant="ghost" onClick={() => setConfirmar(false)}>
                No
              </Btn>
            </div>
          ) : (
            <button onClick={() => setConfirmar(true)} className="inline-flex items-center gap-1.5 text-sm text-pizarra hover:text-terracota">
              <Trash2 className="size-4" /> Borrar reel
            </button>
          )}
        </footer>
      </aside>
    </>
  );
}
