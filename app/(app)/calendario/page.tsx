"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, ExternalLink, Loader2, Pencil, Shuffle, Trash2, X } from "lucide-react";
import { useStore } from "@/components/store";
import { Badge, Btn, Card, PageTitle } from "@/components/ui";
import { aHHMM, deISO, etiquetaDia, hoyAR, sumarDias } from "@/lib/horarios";
import { bloqueado, type ReelVista } from "@/lib/tipos";

const ORIGEN: Record<string, string> = { manual: "Editado a mano", claude: "Escrito por Claude", banco: "Del banco de captions", respaldo: "Caption de respaldo" };

const DIAS_SEM = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
const MESES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];

/** Celdas de la grilla del mes (empieza en lunes), con días del mes anterior/siguiente para completar semanas. */
function grilla(mes: string) {
  const [y, m] = mes.split("-").map(Number);
  const primero = new Date(Date.UTC(y, m - 1, 1));
  const offset = (primero.getUTCDay() + 6) % 7; // lunes = 0
  const inicio = sumarDias(primero.toISOString().slice(0, 10), -offset);
  const diasMes = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const total = Math.ceil((offset + diasMes) / 7) * 7;
  return Array.from({ length: total }, (_, i) => sumarDias(inicio, i));
}

const moverMes = (mes: string, n: number) => {
  const [y, m] = mes.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return d.toISOString().slice(0, 7);
};

export default function Calendario() {
  const { reels, repo, call, loaded } = useStore();
  const hoy = hoyAR().dia;
  const [mes, setMes] = useState(hoy.slice(0, 7));
  const [sel, setSel] = useState(hoy);
  const [busyDia, setBusyDia] = useState("");
  const [msg, setMsg] = useState("");

  const porDia = useMemo(() => {
    const m = new Map<string, ReelVista[]>();
    for (const r of reels) {
      const d = deISO(r.programado).dia;
      if (!m.has(d)) m.set(d, []);
      m.get(d)!.push(r);
    }
    return m;
  }, [reels]);

  const sinCaption = reels.filter((r) => r.estadoReel === "sin_caption").length;
  const celdas = grilla(mes);
  const lista = porDia.get(sel) ?? [];
  const movibles = lista.filter((r) => !bloqueado(r) && new Date(r.programado).getTime() > Date.now() + 120000).length;
  const [y, m] = mes.split("-").map(Number);

  async function repartirDia(dia: string) {
    setBusyDia(dia);
    setMsg(await call("POST", "/api/dias", { dia }));
    setBusyDia("");
  }

  return (
    <>
      <PageTitle
        title="Calendario"
        sub="Tocá un día para ver sus reels. Desde ahí cambiás el caption, movés o borrás."
        right={
          <Link href="/">
            <Btn variant="accent">Programar más</Btn>
          </Link>
        }
      />
      {sinCaption > 0 && (
        <div className="mb-5 rounded-lg border border-durazno bg-durazno/20 px-4 py-2.5 text-sm text-terracota">
          Hay <b>{sinCaption}</b> reel{sinCaption > 1 ? "s" : ""} con el caption de respaldo (su producto no tiene banco de captions).
        </div>
      )}
      {msg && <div className="mb-4 rounded-lg border border-durazno bg-durazno/20 px-4 py-2 text-sm text-terracota">{msg}</div>}

      <Card>
        <div className="mb-4 flex items-center justify-between">
          <button onClick={() => setMes(moverMes(mes, -1))} className="grid size-9 place-items-center rounded-lg hover:bg-arena" title="Mes anterior">
            <ChevronLeft className="size-5" />
          </button>
          <div className="text-center">
            <h2 className="text-lg font-semibold">
              {MESES[m - 1]} {y}
            </h2>
            {mes !== hoy.slice(0, 7) && (
              <button onClick={() => { setMes(hoy.slice(0, 7)); setSel(hoy); }} className="text-xs font-semibold text-terracota hover:underline">
                Volver a hoy
              </button>
            )}
          </div>
          <button onClick={() => setMes(moverMes(mes, 1))} className="grid size-9 place-items-center rounded-lg hover:bg-arena" title="Mes siguiente">
            <ChevronRight className="size-5" />
          </button>
        </div>

        <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold tracking-wide text-pizarra uppercase">
          {DIAS_SEM.map((d) => (
            <div key={d} className="py-1">
              {d}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-1">
          {celdas.map((d) => {
            const delMes = d.slice(0, 7) === mes;
            const rs = porDia.get(d) ?? [];
            const pub = rs.filter((r) => r.estadoReel === "publicado").length;
            const err = rs.filter((r) => r.estadoReel === "error" || r.estadoReel === "parcial").length;
            const pasado = d < hoy;
            const esHoy = d === hoy;
            const activo = d === sel;
            return (
              <button
                key={d}
                onClick={() => {
                  setSel(d);
                  if (!delMes) setMes(d.slice(0, 7));
                }}
                className={`flex min-h-[74px] flex-col items-start rounded-lg border p-1.5 text-left transition sm:min-h-[92px] sm:p-2 ${
                  activo ? "border-petroleo bg-petroleo text-crema" : rs.length ? "border-terracota/30 bg-durazno/15 hover:bg-durazno/30" : "border-niebla/20 bg-white/50 hover:bg-white"
                } ${!delMes ? "opacity-40" : pasado && !activo ? "opacity-70" : ""}`}
              >
                <span
                  className={`grid size-6 place-items-center rounded-full text-xs font-semibold ${
                    esHoy ? (activo ? "bg-crema text-petroleo" : "bg-terracota text-crema") : ""
                  }`}
                >
                  {Number(d.slice(8))}
                </span>
                {rs.length > 0 ? (
                  <div className="mt-auto w-full">
                    <div className={`text-sm font-bold sm:text-base ${activo ? "text-crema" : "text-petroleo"}`}>{rs.length}</div>
                    <div className={`text-[10px] leading-tight sm:text-[11px] ${activo ? "text-crema/80" : "text-pizarra"}`}>
                      {rs.length === 1 ? "reel" : "reels"}
                      {pub > 0 && ` · ${pub} ✓`}
                    </div>
                    {err > 0 && <div className="mt-0.5 text-[10px] font-semibold text-terracota">{err} con error</div>}
                  </div>
                ) : (
                  <span className={`mt-auto text-[10px] ${activo ? "text-crema/70" : "text-niebla"}`}>{delMes && !pasado ? "libre" : ""}</span>
                )}
              </button>
            );
          })}
        </div>
      </Card>

      <Card className="mt-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-semibold">{etiquetaDia(sel)}</h2>
            <p className="text-xs text-pizarra">
              {lista.length ? `${lista.length} reels · ${lista.filter((r) => r.estadoReel === "publicado").length} publicados` : "No hay nada programado este día."}
            </p>
          </div>
          <div className="flex gap-2">
            {movibles > 1 && (
              <Btn variant="ghost" onClick={() => repartirDia(sel)} disabled={!!busyDia}>
                {busyDia === sel ? <Loader2 className="size-4 animate-spin" /> : <Shuffle className="size-4" />} Repartir parejo
              </Btn>
            )}
            {sel >= hoy && (
              <Link href={`/?dia=${sel}`}>
                <Btn variant="ghost">Programar este día</Btn>
              </Link>
            )}
          </div>
        </div>
        {!loaded ? (
          <div className="flex items-center gap-2 text-sm text-pizarra">
            <Loader2 className="size-4 animate-spin" /> Cargando…
          </div>
        ) : (
          lista.length > 0 && (
            <div className="divide-y divide-niebla/20">
              {lista.map((r) => (
                <Fila key={r.id} r={r} repo={repo} />
              ))}
            </div>
          )
        )}
      </Card>
    </>
  );
}

function Fila({ r, repo }: { r: ReelVista; repo: string }) {
  const { call } = useStore();
  const [abierto, setAbierto] = useState(false);
  const [caption, setCaption] = useState(r.caption);
  const { dia, min } = deISO(r.programado);
  const [nDia, setNDia] = useState(dia);
  const [nHora, setNHora] = useState(aHHMM(min));
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");
  const fijo = bloqueado(r);
  useEffect(() => setCaption(r.caption), [r.caption]);
  const thumb = r.frames ? `https://raw.githubusercontent.com/${repo}/datos/frames/${r.id}-0.jpg` : "";

  const accion = async (tipo: string, fn: () => Promise<string>) => {
    setBusy(tipo);
    const e = await fn();
    setBusy("");
    setMsg(e);
    if (!e && tipo !== "caption") setAbierto(false);
  };

  return (
    <div className="py-3">
      <button onClick={() => setAbierto(!abierto)} className="flex w-full items-center gap-3 text-left">
        <div className="h-16 w-9 shrink-0 overflow-hidden rounded bg-petroleo">
          {thumb && <img src={thumb} alt="" className="h-full w-full object-cover" onError={(e) => (e.currentTarget.style.display = "none")} />}
        </div>
        <div className="w-14 shrink-0 text-lg font-bold">{aHHMM(min)}</div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <Badge estado={r.estadoReel} />
            {r.vaTiktok && <span className="rounded-full bg-petroleo/10 px-2 py-0.5 text-[11px] font-semibold text-petroleo">+ TikTok</span>}
            <span className="truncate text-xs text-pizarra">{r.nombre}</span>
          </div>
          <p className="mt-1 line-clamp-1 text-sm text-petroleo/80">{r.caption.split("\n")[0]}</p>
          {(r.ig?.error || r.fb?.error || r.tk?.error) && (
            <p className="mt-1 text-xs text-terracota">
              {r.ig?.error && `Instagram: ${r.ig.error}`} {r.fb?.error && `Facebook: ${r.fb.error}`} {r.tk?.error && `TikTok: ${r.tk.error}`}
            </p>
          )}
        </div>
        <div className="hidden shrink-0 gap-2 text-xs sm:flex">
          {r.ig?.link && (
            <a href={r.ig.link} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className="inline-flex items-center gap-1 text-terracota hover:underline">
              IG <ExternalLink className="size-3" />
            </a>
          )}
          {r.fb?.link && (
            <a href={r.fb.link} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className="inline-flex items-center gap-1 text-terracota hover:underline">
              FB <ExternalLink className="size-3" />
            </a>
          )}
          {r.tk?.link && (
            <a href={r.tk.link} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className="inline-flex items-center gap-1 text-terracota hover:underline">
              TK <ExternalLink className="size-3" />
            </a>
          )}
          {!fijo && <Pencil className="size-4 text-niebla" />}
        </div>
      </button>

      {abierto && (
        <div className="mt-3 ml-12 space-y-3 rounded-lg bg-arena/40 p-3">
          <div>
            <div className="mb-1 flex items-center justify-between">
              <span className="nb-label">Caption</span>
              <span className="text-[11px] text-pizarra">{ORIGEN[r.captionOrigen]}</span>
            </div>
            <textarea
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              disabled={!!r.ig}
              rows={6}
              className="w-full rounded-lg border border-niebla/40 bg-white p-2.5 text-sm disabled:opacity-70"
            />
            {!r.ig && (
              <div className="mt-2 flex flex-wrap gap-2">
                <Btn onClick={() => accion("caption", () => call("PATCH", `/api/reels/${r.id}`, { caption }))} disabled={!!busy || caption === r.caption}>
                  {busy === "caption" && <Loader2 className="size-4 animate-spin" />} Guardar caption
                </Btn>
                {r.captionOrigen === "manual" && (
                  <Btn variant="ghost" onClick={() => accion("caption", async () => { const e = await call("PATCH", `/api/reels/${r.id}`, { caption: null }); return e; })} disabled={!!busy}>
                    Volver al de Claude
                  </Btn>
                )}
              </div>
            )}
          </div>

          {!fijo && (
            <div>
              <span className="nb-label">Mover</span>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <input type="date" value={nDia} min={hoyAR().dia} onChange={(e) => setNDia(e.target.value)} className="h-10 rounded-lg border border-niebla/40 bg-white px-2 text-sm" />
                <input type="time" value={nHora} onChange={(e) => setNHora(e.target.value)} className="h-10 rounded-lg border border-niebla/40 bg-white px-2 text-sm" />
                <Btn variant="ghost" onClick={() => accion("mover", () => call("PATCH", `/api/reels/${r.id}`, { dia: nDia, hora: nHora }))} disabled={!!busy}>
                  {busy === "mover" && <Loader2 className="size-4 animate-spin" />} Mover a esa hora
                </Btn>
                {nDia !== dia && (
                  <Btn variant="ghost" onClick={() => accion("mover", () => call("PATCH", `/api/reels/${r.id}`, { dia: nDia }))} disabled={!!busy}>
                    Al hueco libre de ese día
                  </Btn>
                )}
              </div>
            </div>
          )}

          <div className="flex items-center justify-between gap-2">
            {!r.ig ? (
              <button
                onClick={() => confirm("¿Borrar este reel de la programación? El video se elimina.") && accion("borrar", () => call("DELETE", `/api/reels/${r.id}`))}
                className="inline-flex items-center gap-1 text-sm text-terracota hover:underline"
                disabled={!!busy}
              >
                {busy === "borrar" ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />} Borrar
              </button>
            ) : (
              <span />
            )}
            <button onClick={() => setAbierto(false)} className="inline-flex items-center gap-1 text-xs text-pizarra hover:text-petroleo">
              <X className="size-3.5" /> Cerrar
            </button>
          </div>
          {msg && <p className="text-sm text-terracota">{msg}</p>}
        </div>
      )}
    </div>
  );
}
