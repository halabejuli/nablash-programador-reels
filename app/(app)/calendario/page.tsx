"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ExternalLink, Loader2, Pencil, Shuffle, Trash2, X } from "lucide-react";
import { useStore } from "@/components/store";
import { Badge, Btn, Card, PageTitle } from "@/components/ui";
import { aHHMM, deISO, etiquetaDia, hoyAR } from "@/lib/horarios";
import { bloqueado, type ReelVista } from "@/lib/tipos";

const ORIGEN: Record<string, string> = { manual: "Editado a mano", claude: "Escrito por Claude", respaldo: "Caption de respaldo" };

export default function Calendario() {
  const { reels, repo, call, loaded } = useStore();
  const [verPasados, setVerPasados] = useState(false);
  const [busyDia, setBusyDia] = useState("");
  const [msg, setMsg] = useState("");
  const hoy = hoyAR().dia;

  const porDia = useMemo(() => {
    const m = new Map<string, ReelVista[]>();
    for (const r of reels) {
      const d = deISO(r.programado).dia;
      if (!m.has(d)) m.set(d, []);
      m.get(d)!.push(r);
    }
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [reels]);

  const futuros = porDia.filter(([d]) => d >= hoy);
  const pasados = porDia.filter(([d]) => d < hoy).reverse();
  const sinCaption = reels.filter((r) => r.estadoReel === "sin_caption").length;

  async function repartirDia(dia: string) {
    setBusyDia(dia);
    setMsg(await call("POST", "/api/dias", { dia }));
    setBusyDia("");
  }

  return (
    <>
      <PageTitle
        title="Calendario"
        sub="Lo que está programado, día por día. Tocá un reel para cambiar el caption, moverlo o borrarlo."
        right={
          <Link href="/">
            <Btn variant="accent">Programar más</Btn>
          </Link>
        }
      />
      {sinCaption > 0 && (
        <div className="mb-5 rounded-lg border border-durazno bg-durazno/20 px-4 py-2.5 text-sm text-terracota">
          Hay <b>{sinCaption}</b> reel{sinCaption > 1 ? "s" : ""} con el caption de respaldo. Escribile <b>"captions"</b> a Claude para que los escriba.
        </div>
      )}
      {msg && <div className="mb-4 rounded-lg border border-durazno bg-durazno/20 px-4 py-2 text-sm text-terracota">{msg}</div>}

      {!loaded ? (
        <div className="flex items-center gap-2 text-sm text-pizarra">
          <Loader2 className="size-4 animate-spin" /> Cargando…
        </div>
      ) : futuros.length === 0 ? (
        <Card>
          <p className="text-sm text-pizarra">
            No hay nada programado.{" "}
            <Link href="/" className="font-semibold text-terracota underline">
              Subí una tanda
            </Link>
            .
          </p>
        </Card>
      ) : (
        <div className="space-y-6">
          {futuros.map(([dia, lista]) => {
            const movibles = lista.filter((r) => !bloqueado(r) && new Date(r.programado).getTime() > Date.now() + 120000).length;
            return (
              <Card key={dia}>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-semibold">{etiquetaDia(dia)}</h2>
                    <p className="text-xs text-pizarra">
                      {lista.length} reels · {lista.filter((r) => r.estadoReel === "publicado").length} publicados
                    </p>
                  </div>
                  {movibles > 1 && (
                    <Btn variant="ghost" onClick={() => repartirDia(dia)} disabled={!!busyDia}>
                      {busyDia === dia ? <Loader2 className="size-4 animate-spin" /> : <Shuffle className="size-4" />} Repartir parejo
                    </Btn>
                  )}
                </div>
                <div className="divide-y divide-niebla/20">
                  {lista.map((r) => (
                    <Fila key={r.id} r={r} repo={repo} />
                  ))}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {pasados.length > 0 && (
        <div className="mt-8">
          <button onClick={() => setVerPasados(!verPasados)} className="text-sm font-semibold text-pizarra hover:text-petroleo">
            {verPasados ? "Ocultar" : "Ver"} días anteriores ({pasados.reduce((n, [, l]) => n + l.length, 0)} reels)
          </button>
          {verPasados && (
            <div className="mt-3 space-y-4">
              {pasados.map(([dia, lista]) => (
                <Card key={dia} title={etiquetaDia(dia)}>
                  <div className="divide-y divide-niebla/20">
                    {lista.map((r) => (
                      <Fila key={r.id} r={r} repo={repo} />
                    ))}
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}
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
