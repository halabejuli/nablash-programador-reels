"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight, Loader2, Plus, RotateCcw, Shuffle } from "lucide-react";
import { useStore } from "@/components/store";
import { Detalle } from "@/components/detalle";
import { BadgeReel, Puntos, thumbDe } from "@/components/redes";
import { celdasMes, moverMes, nombreMes } from "@/components/minical";
import { aHHMM, aMin, deISO, etiquetaDia, hoyAR, sumarDias, ventana } from "@/lib/horarios";
import type { ReelVista } from "@/lib/tipos";

type Vista = "agenda" | "semana" | "mes";
const HORA_PX = 76;
const DIAS_CORTO = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];

const lunesDe = (d: string) => {
  const [y, m, dd] = d.split("-").map(Number);
  const w = (new Date(Date.UTC(y, m - 1, dd)).getUTCDay() + 6) % 7;
  return sumarDias(d, -w);
};

function tituloSemana(lunes: string) {
  const dom = sumarDias(lunes, 6);
  const f = (d: string, mes: boolean) => {
    const [y, m, dd] = d.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, dd)).toLocaleDateString("es-AR", { day: "numeric", ...(mes ? { month: "short" } : {}), timeZone: "UTC" });
  };
  return `${f(lunes, lunes.slice(5, 7) !== dom.slice(5, 7))} – ${f(dom, true)} ${dom.slice(0, 4)}`;
}

export default function Calendario() {
  const { reels, config, repo, loaded, call } = useStore();
  const router = useRouter();
  const q = useSearchParams();
  const hoy = hoyAR().dia;
  const dia = q.get("dia") || hoy;
  const [vista, setVistaState] = useState<Vista>("semana");
  const [abierto, setAbierto] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [reAbierto, setReAbierto] = useState(false);
  const [reDia, setReDia] = useState(sumarDias(hoyAR().dia, 1));

  useEffect(() => {
    const v = q.get("vista") as Vista | null;
    if (v) setVistaState(v);
    else if (window.innerWidth < 768) setVistaState("agenda");
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const ir = (d: string, v: Vista = vista) => {
    setVistaState(v);
    router.replace(`/?dia=${d}${v !== "semana" ? `&vista=${v}` : ""}`, { scroll: false });
  };

  const porDia = useMemo(() => {
    const m = new Map<string, ReelVista[]>();
    for (const r of reels) {
      const d = deISO(r.programado).dia;
      m.set(d, [...(m.get(d) ?? []), r]);
    }
    return m;
  }, [reels]);

  const navegar = (n: number) => {
    if (vista === "mes") ir(moverMes(dia.slice(0, 7), n) + "-01");
    else ir(sumarDias(dia, vista === "semana" ? 7 * n : 7 * n));
  };

  const delDia = porDia.get(dia) ?? [];
  const conError = delDia.filter((r) => (["ig", "fb", "tk"] as const).some((k) => r.redes[k].estado === "error") && (r.ig || r.tk || r.fb?.estado === "publicado" || new Date(r.programado).getTime() <= Date.now() + 6 * 60e3));
  const pendientesDia = delDia.filter((r) => r.estadoReel === "programado" || r.estadoReel === "programando");
  const titulo = vista === "mes" ? nombreMes(dia.slice(0, 7)) : vista === "semana" ? tituloSemana(lunesDe(dia)) : "Próximos días";

  return (
    <div className="flex h-full flex-col">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h1 className="mr-2 text-2xl font-bold tracking-tight">{titulo}</h1>
        <div className="flex items-center rounded-lg border border-niebla/30 bg-white/80">
          <button onClick={() => navegar(-1)} className="grid size-9 place-items-center hover:bg-arena/60" aria-label="Anterior">
            <ChevronLeft className="size-4" />
          </button>
          <button onClick={() => ir(hoy)} className="h-9 border-x border-niebla/30 px-3 text-sm font-semibold hover:bg-arena/60">
            Hoy
          </button>
          <button onClick={() => navegar(1)} className="grid size-9 place-items-center hover:bg-arena/60" aria-label="Siguiente">
            <ChevronRight className="size-4" />
          </button>
        </div>
        <div className="ml-auto flex rounded-lg border border-niebla/30 bg-white/80 p-0.5 text-sm font-semibold">
          {(["agenda", "semana", "mes"] as Vista[]).map((v) => (
            <button key={v} onClick={() => ir(dia, v)} className={`rounded-md px-3 py-1.5 capitalize transition ${vista === v ? "bg-petroleo text-crema" : "text-pizarra hover:text-petroleo"}`}>
              {v}
            </button>
          ))}
        </div>
      </div>

      {/* Barra del día elegido */}
      <div className="nb-card mb-4 flex flex-wrap items-center gap-3 px-4 py-3">
        <div className="mr-auto">
          <div className="text-sm font-bold">{etiquetaDia(dia)}</div>
          <div className="text-xs text-pizarra">
            {delDia.length
              ? `${delDia.length} reels · ${delDia.filter((r) => r.estadoReel === "publicado").length} publicados · ${delDia.filter((r) => r.redes.fb.estado === "programado").length} programados en Meta`
              : "Sin reels"}
          </div>
        </div>
        {pendientesDia.length > 1 && (
          <button
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setMsg(await call("POST", "/api/dias", { dia }));
              setBusy(false);
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-niebla/40 bg-white px-3 text-sm font-semibold hover:bg-arena/50 disabled:opacity-50"
          >
            {busy ? <Loader2 className="size-4 animate-spin" /> : <Shuffle className="size-4" />} Repartir parejo
          </button>
        )}
        {!!ventana(dia, config) && (
          <Link href={`/programar?dia=${dia}`} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-petroleo px-3 text-sm font-semibold text-crema hover:bg-petroleo-osc">
            <Plus className="size-4" /> Programar este día
          </Link>
        )}
        {conError.length > 0 && !reAbierto && (
          <button
            onClick={() => setReAbierto(true)}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-terracota/50 bg-white px-3 text-sm font-semibold text-terracota hover:bg-durazno/20"
          >
            <RotateCcw className="size-4" /> Reprogramar {conError.length} con error
          </button>
        )}
        {conError.length > 0 && reAbierto && (
          <div className="flex w-full flex-wrap items-center gap-2 rounded-lg bg-durazno/15 p-2 text-sm">
            <span className="text-pizarra">Los {conError.length} con error, solo en las redes donde fallaron, repartidos el día:</span>
            <input type="date" value={reDia} min={hoy} onChange={(e) => setReDia(e.target.value)} className="h-9 rounded-lg border border-niebla/30 bg-white px-2" />
            <button
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                const e = await call("POST", "/api/reprogramar", { ids: conError.map((r) => r.id), dia: reDia });
                setBusy(false);
                setMsg(e);
                if (!e) {
                  setReAbierto(false);
                  ir(reDia);
                }
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-petroleo px-3 font-semibold text-crema disabled:opacity-50"
            >
              {busy ? <Loader2 className="size-4 animate-spin" /> : <RotateCcw className="size-4" />} Reprogramar
            </button>
            <button onClick={() => setReAbierto(false)} className="px-2 text-pizarra hover:text-terracota">
              Cancelar
            </button>
          </div>
        )}
        {msg && <span className="w-full text-sm text-terracota">{msg}</span>}
      </div>

      {!loaded ? (
        <div className="grid flex-1 place-items-center py-20 text-pizarra">
          <Loader2 className="size-6 animate-spin" />
        </div>
      ) : vista === "semana" ? (
        <Semana dia={dia} porDia={porDia} onDia={(d) => ir(d)} onReel={setAbierto} />
      ) : vista === "mes" ? (
        <Mes dia={dia} porDia={porDia} repo={repo} onDia={(d) => ir(d, "semana")} />
      ) : (
        <Agenda dia={dia} porDia={porDia} repo={repo} onReel={setAbierto} />
      )}

      {abierto && <Detalle id={abierto} onClose={() => setAbierto(null)} />}
    </div>
  );
}

function Semana({ dia, porDia, onDia, onReel }: { dia: string; porDia: Map<string, ReelVista[]>; onDia: (d: string) => void; onReel: (id: string) => void }) {
  const { config } = useStore();
  const lunes = lunesDe(dia);
  const dias = Array.from({ length: 7 }, (_, i) => sumarDias(lunes, i));
  const hoy = hoyAR();
  const scroller = useRef<HTMLDivElement>(null);

  const mins = dias.flatMap((d) => (porDia.get(d) ?? []).map((r) => deISO(r.programado).min));
  const hIni = Math.min(Math.floor(aMin(config.inicio) / 60), ...mins.map((m) => Math.floor(m / 60)));
  const hFin = Math.max(Math.ceil(aMin(config.fin) / 60), ...mins.map((m) => Math.ceil((m + 1) / 60)));
  const horas = Array.from({ length: hFin - hIni }, (_, i) => hIni + i);
  const topDe = (m: number) => ((m - hIni * 60) / 60) * HORA_PX;

  useEffect(() => {
    if (!scroller.current) return;
    const m = dias.includes(hoy.dia) ? hoy.min - 90 : (porDia.get(dia)?.[0] ? deISO(porDia.get(dia)![0].programado).min - 60 : hIni * 60);
    scroller.current.scrollTop = Math.max(0, topDe(m));
  }, [lunes]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="nb-card flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="overflow-x-auto">
        <div className="min-w-[860px]">
          <div className="grid grid-cols-[56px_repeat(7,1fr)] border-b border-niebla/20 bg-white/60">
            <div />
            {dias.map((d, i) => {
              const n = porDia.get(d)?.length ?? 0;
              const sel = d === dia;
              const esHoy = d === hoy.dia;
              return (
                <button key={d} onClick={() => onDia(d)} className={`flex items-center justify-center gap-2 border-l border-niebla/15 py-2.5 transition ${sel ? "bg-durazno/25" : "hover:bg-arena/40"}`}>
                  <span className={`text-xs font-semibold ${esHoy ? "text-terracota" : "text-pizarra"}`}>{DIAS_CORTO[i]}</span>
                  <span className={`grid size-7 place-items-center rounded-full text-sm font-bold ${esHoy ? "bg-terracota text-crema" : sel ? "bg-petroleo text-crema" : ""}`}>{Number(d.slice(8))}</span>
                  {n > 0 && <span className="rounded-full bg-arena px-1.5 text-[10px] font-bold text-pizarra">{n}</span>}
                </button>
              );
            })}
          </div>
        </div>
      </div>
      <div ref={scroller} className="min-h-0 flex-1 overflow-auto" style={{ maxHeight: "calc(100vh - 250px)" }}>
        <div className="relative grid min-w-[860px] grid-cols-[56px_repeat(7,1fr)]" style={{ height: horas.length * HORA_PX }}>
          <div className="relative">
            {horas.map((h, i) => (
              <div key={h} className="absolute right-2 -translate-y-1/2 text-[11px] font-medium text-niebla" style={{ top: i * HORA_PX }}>
                {i > 0 && `${String(h).padStart(2, "0")}:00`}
              </div>
            ))}
          </div>
          {dias.map((d) => {
            const lista = porDia.get(d) ?? [];
            return (
              <div key={d} className={`relative border-l border-niebla/15 ${d === dia ? "bg-durazno/10" : ""} ${d < hoy.dia ? "bg-arena/25" : ""}`}>
                {horas.map((h, i) => (
                  <div key={h} className="absolute inset-x-0 border-t border-niebla/10" style={{ top: i * HORA_PX }} />
                ))}
                {d === hoy.dia && hoy.min >= hIni * 60 && hoy.min <= hFin * 60 && (
                  <div className="absolute inset-x-0 z-20 flex items-center" style={{ top: topDe(hoy.min) }}>
                    <span className="-ml-1 size-2 rounded-full bg-terracota" />
                    <span className="h-px flex-1 bg-terracota" />
                  </div>
                )}
                {lista.map((r) => {
                  const m = deISO(r.programado).min;
                  return (
                    <button
                      key={r.id}
                      onClick={() => onReel(r.id)}
                      className={`group absolute inset-x-1 z-10 flex h-[30px] items-center gap-1.5 overflow-hidden rounded-md border-l-[3px] bg-white px-1.5 text-left shadow-sm ring-1 ring-niebla/20 transition hover:z-30 hover:shadow-md ${
                        r.estadoReel === "publicado"
                          ? "border-emerald-600"
                          : r.estadoReel === "error" || r.estadoReel === "parcial"
                          ? "border-terracota"
                          : r.estadoReel === "publicando"
                          ? "border-durazno"
                          : r.estadoReel === "programando"
                          ? "border-niebla"
                          : "border-petroleo"
                      }`}
                      style={{ top: topDe(m) - 15 }}
                      title={r.caption}
                    >
                      <span className="text-[11px] font-bold">{aHHMM(m)}</span>
                      <span className="ml-auto">
                        <Puntos r={r} />
                      </span>
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function Mes({ dia, porDia, repo, onDia }: { dia: string; porDia: Map<string, ReelVista[]>; repo: string; onDia: (d: string) => void }) {
  const mes = dia.slice(0, 7);
  const hoy = hoyAR().dia;
  return (
    <div className="nb-card overflow-hidden">
      <div className="grid grid-cols-7 border-b border-niebla/20 bg-white/60 text-center text-xs font-semibold text-pizarra">
        {DIAS_CORTO.map((d) => (
          <div key={d} className="py-2">
            {d}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {celdasMes(mes).map((d) => {
          const lista = porDia.get(d) ?? [];
          const fuera = d.slice(0, 7) !== mes;
          const pub = lista.filter((r) => r.estadoReel === "publicado").length;
          const err = lista.some((r) => r.estadoReel === "error" || r.estadoReel === "parcial");
          return (
            <button
              key={d}
              onClick={() => onDia(d)}
              className={`flex min-h-[112px] flex-col gap-1 border-r border-b border-niebla/15 p-2 text-left transition hover:bg-durazno/15 ${fuera ? "bg-arena/30 text-niebla" : ""} ${d === dia ? "bg-durazno/20" : ""}`}
            >
              <span className={`grid size-7 place-items-center rounded-full text-sm font-bold ${d === hoy ? "bg-terracota text-crema" : ""}`}>{Number(d.slice(8))}</span>
              {lista.length > 0 && (
                <>
                  <div className="flex -space-x-2">
                    {lista.slice(0, 5).map((r) => (
                      <img key={r.id} src={thumbDe(r, repo)} alt="" className="h-9 w-6 rounded object-cover ring-2 ring-white" />
                    ))}
                  </div>
                  <span className="text-[11px] font-semibold text-petroleo">{lista.length} reels</span>
                  <span className={`text-[10px] ${err ? "text-terracota" : "text-pizarra"}`}>
                    {err ? "Hay errores" : pub === lista.length ? "Todo publicado" : pub ? `${pub} publicados` : "Programados"}
                  </span>
                </>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Agenda({ dia, porDia, repo, onReel }: { dia: string; porDia: Map<string, ReelVista[]>; repo: string; onReel: (id: string) => void }) {
  const dias = Array.from({ length: 21 }, (_, i) => sumarDias(dia, i)).filter((d) => porDia.has(d));
  if (!dias.length)
    return (
      <div className="nb-card grid place-items-center px-6 py-16 text-center text-sm text-pizarra">
        No hay reels programados en las próximas 3 semanas.
        <Link href={`/programar?dia=${dia}`} className="mt-3 font-semibold text-terracota hover:underline">
          Programar reels →
        </Link>
      </div>
    );
  return (
    <div className="space-y-5">
      {dias.map((d) => (
        <section key={d}>
          <h2 className="mb-2 text-sm font-bold">{etiquetaDia(d)}</h2>
          <div className="nb-card divide-y divide-niebla/15 overflow-hidden">
            {porDia.get(d)!.map((r) => (
              <button key={r.id} onClick={() => onReel(r.id)} className="flex w-full items-center gap-3 px-3 py-2.5 text-left transition hover:bg-durazno/10">
                <span className="w-12 text-sm font-bold">{aHHMM(deISO(r.programado).min)}</span>
                <img src={thumbDe(r, repo)} alt="" className="h-12 w-[27px] shrink-0 rounded object-cover" />
                <span className="min-w-0 flex-1 truncate text-sm text-pizarra">{r.caption.split("\n")[0]}</span>
                <span className="hidden sm:block">
                  <BadgeReel r={r} />
                </span>
                <Puntos r={r} size="md" />
              </button>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

