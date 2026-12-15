"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { CalendarCheck2, CheckCircle2, Clock, Film, Loader2, MessageSquareText, Trash2, UploadCloud, X } from "lucide-react";
import { useStore } from "@/components/store";
import { Btn, Card, PageTitle } from "@/components/ui";
import { aHHMM, deISO, etiquetaDia, hoyAR, repartir, sumarDias, ventana } from "@/lib/horarios";
import { mb, nuevoId, sacarFrames, subirVideo } from "@/lib/cliente";
import type { Red, Redes } from "@/lib/tipos";

const NOMBRE_RED: Record<Red, string> = { ig: "Instagram", fb: "Facebook", tk: "TikTok" };

type Item = {
  id: string;
  file: File;
  frames?: string[];
  pct: number;
  estado: "leyendo" | "listo" | "subiendo" | "subido" | "error";
  url?: string;
  error?: string;
};

export default function Programar() {
  const { config, reels, call, loaded } = useStore();
  const [items, setItems] = useState<Item[]>([]);
  const [producto, setProducto] = useState(0);
  const [dia, setDia] = useState(hoyAR().dia);
  const [modoHora, setModoHora] = useState<"auto" | "manual">("auto");
  const [hora, setHora] = useState("12:00");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [hechos, setHechos] = useState<{ id: string; thumb?: string; nombre: string }[] | null>(null);
  const [drag, setDrag] = useState(false);
  const [redes, setRedes] = useState<Redes>({ ig: true, fb: true, tk: true });
  // Arranca con lo de Ajustes (Facebook/TikTok prendidos o no).
  useEffect(() => {
    if (loaded) setRedes({ ig: true, fb: config.facebook, tk: config.tiktok });
  }, [loaded]); // eslint-disable-line react-hooks/exhaustive-deps
  const ningunaRed = !redes.ig && !redes.fb && !redes.tk;
  const listaRedes = (Object.keys(NOMBRE_RED) as Red[]).filter((k) => redes[k]).map((k) => NOMBRE_RED[k]);
  const input = useRef<HTMLInputElement>(null);
  const itemsRef = useRef(items);
  itemsRef.current = items;

  const upd = (id: string, p: Partial<Item>) => setItems((xs) => xs.map((x) => (x.id === id ? { ...x, ...p } : x)));

  // Día que viene del calendario (?dia=2026-12-14); si hoy ya no queda horario, arrancar en mañana.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("dia");
    if (q && /^\d{4}-\d{2}-\d{2}$/.test(q) && q >= hoyAR().dia) return setDia(q);
    if (loaded && !ventana(dia, config)) setDia(sumarDias(hoyAR().dia, 1));
  }, [loaded]); // eslint-disable-line react-hooks/exhaustive-deps

  async function agregar(files: FileList | File[]) {
    const nuevos: Item[] = [...files]
      .filter((f) => f.type.startsWith("video/") || /\.(mp4|mov|m4v|webm)$/i.test(f.name))
      .sort((a, b) => a.name.localeCompare(b.name, "es", { numeric: true }))
      .map((file) => ({ id: nuevoId(), file, pct: 0, estado: "leyendo" }));
    if (!nuevos.length) return setMsg("Eso no parece un video. Subí archivos .mp4 o .mov.");
    setMsg("");
    setHechos(null);
    setItems((xs) => [...xs, ...nuevos]);
    for (const it of nuevos) {
      try {
        upd(it.id, { frames: await sacarFrames(it.file), estado: "listo" });
      } catch (e) {
        upd(it.id, { estado: "error", error: (e as Error).message });
      }
    }
  }

  const dias = useMemo(() => Array.from({ length: 8 }, (_, i) => sumarDias(hoyAR().dia, i)), []);
  const pendientesDe = (d: string) => reels.filter((r) => deISO(r.programado).dia === d && (r.estadoReel === "programado" || r.estadoReel === "programando"));
  const totalDe = (d: string) => reels.filter((r) => deISO(r.programado).dia === d).length;

  const validos = items.filter((i) => i.estado !== "error");
  const suelto = validos.length === 1;
  const prod = config.productos[producto] ?? config.productos[0];

  const previa = useMemo(() => {
    if (!validos.length) return null;
    const n = pendientesDe(dia).length + validos.length;
    const mins = repartir(n, dia, { ...config, variacion: false });
    if (!mins || !mins.length) return { error: "Ese día ya no tiene horario disponible." };
    const paso = mins.length > 1 ? Math.round((mins[mins.length - 1] - mins[0]) / (mins.length - 1)) : 0;
    return { n, desde: aHHMM(mins[0]), hasta: aHHMM(mins[mins.length - 1]), paso };
  }, [validos.length, dia, config, reels]); // eslint-disable-line react-hooks/exhaustive-deps

  async function programar() {
    if (!prod) return setMsg("Cargá un producto en Ajustes.");
    if (ningunaRed) return setMsg("Elegí al menos una red.");
    setBusy(true);
    setMsg("");
    const lista = itemsRef.current.filter((i) => i.estado !== "error").map((i) => ({ ...i }));
    const fallas: string[] = [];
    // Subir de a 2 videos a la vez.
    let k = 0;
    await Promise.all(
      [0, 1].map(async () => {
        while (k < lista.length) {
          const it = lista[k++];
          if (it.url) continue;
          upd(it.id, { estado: "subiendo", pct: 0 });
          try {
            const url = await subirVideo(it.id, it.file, (pct) => upd(it.id, { pct }));
            it.url = url;
            upd(it.id, { estado: "subido", url, pct: 100 });
          } catch (e) {
            const error = `No se pudo subir: ${(e as Error).message}`;
            fallas.push(`${it.file.name}: ${(e as Error).message}`);
            upd(it.id, { estado: "error", error });
          }
        }
      })
    );
    // Ojo: usar `lista` (los objetos que acabamos de subir), no el estado de React, que todavía no se actualizó.
    const subidos = lista.filter((i) => i.url);
    if (!subidos.length) {
      setBusy(false);
      return setMsg(`No se pudo subir ningún video. ${fallas[0] ?? ""}`);
    }
    const err = await call("POST", "/api/reels", {
      dia,
      redes,
      hora: suelto && modoHora === "manual" ? hora : undefined,
      reels: subidos.map((i) => ({
        id: i.id,
        nombre: i.file.name,
        url: i.url,
        size: i.file.size,
        producto: prod.nombre,
        palabra: prod.palabra,
        frames: i.frames ?? [],
      })),
    });
    setBusy(false);
    if (err) return setMsg(err);
    setHechos(subidos.map((i) => ({ id: i.id, thumb: i.frames?.[0], nombre: i.file.name })));
    setItems((xs) => xs.filter((x) => x.estado === "error"));
  }

  const resultado = hechos
    ?.map((h) => ({ ...h, r: reels.find((r) => r.id === h.id) }))
    .filter((x) => x.r)
    .sort((a, b) => a.r!.programado.localeCompare(b.r!.programado));

  return (
    <div className="mx-auto max-w-5xl">
      <PageTitle title="Programar reels" sub="Subí los videos, elegí el día y las redes, y se reparten solos." />

      {resultado && resultado.length > 0 && (
        <Card className="mb-6 border-emerald-700/30">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-2 font-semibold">
              <CheckCircle2 className="size-5 text-emerald-700" /> {resultado.length} reel{resultado.length > 1 ? "s" : ""} programado{resultado.length > 1 ? "s" : ""}
            </div>
            <Link href={`/?dia=${dia}`} className="text-sm font-semibold text-terracota hover:underline">
              Ver calendario →
            </Link>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-6 lg:grid-cols-8">
            {resultado.map(({ id, thumb, r }) => (
              <div key={id} className="overflow-hidden rounded-lg bg-petroleo text-center text-crema">
                {thumb && <img src={thumb} alt="" className="aspect-[9/16] w-full object-cover" />}
                <div className="py-1 text-xs font-semibold">{aHHMM(deISO(r!.programado).min)}</div>
              </div>
            ))}
          </div>
          <div className="mt-4 flex items-start gap-2 rounded-lg bg-arena/60 p-3 text-sm">
            <MessageSquareText className="mt-0.5 size-4 shrink-0 text-terracota" />
            <span>
              Sale en {listaRedes.join(", ")}. Facebook queda programado en Meta en unos segundos (lo ves en el calendario y en Business Suite); Instagram y TikTok salen en el minuto exacto. Cada reel ya tiene un caption del banco. Si querés captions hechos a medida mirando cada video, escribile <b>"captions"</b> a Claude.
            </span>
          </div>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDrag(true);
            }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDrag(false);
              if (!busy) agregar(e.dataTransfer.files);
            }}
            onClick={() => !busy && input.current?.click()}
            className={`nb-card flex cursor-pointer flex-col items-center justify-center gap-2 border-2 border-dashed px-6 py-10 text-center transition ${
              drag ? "border-terracota bg-durazno/20" : "border-niebla/40 hover:border-terracota/60"
            }`}
          >
            <UploadCloud className="size-9 text-terracota" />
            <div className="font-semibold">Arrastrá los reels acá o tocá para elegirlos</div>
            <div className="text-sm text-pizarra">Uno solo o toda la tanda (12, 24…). Se ordenan por nombre de archivo.</div>
            <input
              ref={input}
              type="file"
              accept="video/*"
              multiple
              hidden
              onChange={(e) => {
                if (e.target.files) agregar(e.target.files);
                e.target.value = "";
              }}
            />
          </div>

          {items.length > 0 && (
            <Card title={`${validos.length} video${validos.length === 1 ? "" : "s"}`}>
              <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">
                {items.map((it, i) => (
                  <div key={it.id} className="group relative overflow-hidden rounded-lg bg-petroleo text-crema">
                    {it.frames?.[0] ? (
                      <img src={it.frames[0]} alt="" className="aspect-[9/16] w-full object-cover" />
                    ) : (
                      <div className="grid aspect-[9/16] w-full place-items-center">
                        {it.estado === "error" ? <Film className="size-6 text-durazno" /> : <Loader2 className="size-5 animate-spin opacity-70" />}
                      </div>
                    )}
                    <div className="absolute top-1 left-1 rounded bg-petroleo/80 px-1.5 text-[11px] font-bold">{i + 1}</div>
                    {!busy && (
                      <button
                        onClick={() => setItems((xs) => xs.filter((x) => x.id !== it.id))}
                        className="absolute top-1 right-1 grid size-6 place-items-center rounded-full bg-petroleo/80 opacity-0 transition group-hover:opacity-100"
                        title="Sacar"
                      >
                        <X className="size-3.5" />
                      </button>
                    )}
                    {(it.estado === "subiendo" || it.estado === "subido") && (
                      <div className="absolute inset-x-0 bottom-0 h-1.5 bg-petroleo/60">
                        <div className="h-full bg-durazno transition-all" style={{ width: `${it.pct}%` }} />
                      </div>
                    )}
                    <div className="truncate px-1.5 py-1 text-[11px] text-crema/80" title={it.error || it.file.name}>
                      {it.estado === "error" ? <span className="text-durazno">{it.error}</span> : `${it.file.name} · ${mb(it.file.size)}`}
                    </div>
                  </div>
                ))}
              </div>
              {!busy && (
                <button onClick={() => setItems([])} className="mt-3 inline-flex items-center gap-1 text-xs text-pizarra hover:text-terracota">
                  <Trash2 className="size-3.5" /> Sacar todos
                </button>
              )}
            </Card>
          )}
        </div>

        <div className="space-y-4">
          <Card title="Producto">
            <select
              value={producto}
              onChange={(e) => setProducto(Number(e.target.value))}
              className="h-10 w-full rounded-lg border border-niebla/40 bg-white px-3 text-sm"
            >
              {config.productos.map((p, i) => (
                <option key={i} value={i}>
                  {p.nombre} · comentan {p.palabra || "—"}
                </option>
              ))}
            </select>
            <p className="mt-2 text-xs text-pizarra">
              Claude usa la palabra en el CTA ("Comentá {prod?.palabra}…"). Los productos se cargan en{" "}
              <Link href="/ajustes" className="underline">
                Ajustes
              </Link>
              .
            </p>
          </Card>

          <Card title="Redes">
            <div className="grid grid-cols-3 gap-2">
              {(Object.keys(NOMBRE_RED) as Red[]).map((k) => (
                <button
                  key={k}
                  onClick={() => setRedes((x) => ({ ...x, [k]: !x[k] }))}
                  className={`flex items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-xs font-semibold transition ${
                    redes[k] ? "border-petroleo bg-petroleo text-crema" : "border-niebla/30 bg-white/60 text-pizarra hover:bg-white"
                  }`}
                >
                  {redes[k] && <CheckCircle2 className="size-3.5" />}
                  {NOMBRE_RED[k]}
                </button>
              ))}
            </div>
            <p className={`mt-2 text-xs ${ningunaRed ? "text-terracota" : "text-pizarra"}`}>
              {ningunaRed ? "Elegí al menos una red." : `Esta tanda sale solo en ${listaRedes.join(", ")}. Tocá para prender o apagar cada una.`}
            </p>
          </Card>

          <Card title="Día">
            <div className="grid grid-cols-2 gap-2">
              {dias.map((d) => {
                const disp = !!ventana(d, config);
                const n = totalDe(d);
                return (
                  <button
                    key={d}
                    disabled={!disp}
                    onClick={() => setDia(d)}
                    className={`rounded-lg border px-2.5 py-2 text-left text-xs transition disabled:opacity-40 ${
                      dia === d ? "border-petroleo bg-petroleo text-crema" : "border-niebla/30 bg-white/60 hover:bg-white"
                    }`}
                  >
                    <div className="font-semibold">{etiquetaDia(d).split(" · ")[0].replace(/,.*/, "")}</div>
                    <div className={dia === d ? "text-crema/70" : "text-pizarra"}>
                      {d.slice(8)}/{d.slice(5, 7)} · {n ? `${n} reels` : "vacío"}
                    </div>
                  </button>
                );
              })}
            </div>
            <label className="mt-2 flex items-center gap-2 text-xs text-pizarra">
              Otro día:
              <input
                type="date"
                value={dia}
                min={hoyAR().dia}
                onChange={(e) => e.target.value && setDia(e.target.value)}
                className="h-8 flex-1 rounded-md border border-niebla/40 bg-white px-2 text-sm text-petroleo"
              />
            </label>
          </Card>

          {suelto && (
            <Card title="Hora">
              <div className="flex gap-2">
                <Btn variant={modoHora === "auto" ? "primary" : "ghost"} className="flex-1" onClick={() => setModoHora("auto")}>
                  Automática
                </Btn>
                <Btn variant={modoHora === "manual" ? "primary" : "ghost"} className="flex-1" onClick={() => setModoHora("manual")}>
                  Elegir
                </Btn>
              </div>
              {modoHora === "manual" ? (
                <input type="time" value={hora} onChange={(e) => setHora(e.target.value)} className="mt-3 h-10 w-full rounded-lg border border-niebla/40 bg-white px-3" />
              ) : (
                <p className="mt-2 text-xs text-pizarra">Va al hueco libre más grande del día, sin mover a los demás.</p>
              )}
            </Card>
          )}

          <div className="nb-hero rounded-2xl p-5 text-crema">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <CalendarCheck2 className="size-4" /> {etiquetaDia(dia)}
            </div>
            {previa && "error" in previa ? (
              <p className="mt-2 text-sm text-durazno">{previa.error}</p>
            ) : previa ? (
              <div className="mt-2 space-y-1 text-sm text-crema/85">
                {suelto && modoHora === "manual" ? (
                  <p>
                    Se publica a las <b>{hora}</b>.
                  </p>
                ) : suelto && pendientesDe(dia).length ? (
                  <p>Se suma en el hueco más grande entre los {pendientesDe(dia).length} reels que ya hay.</p>
                ) : (
                  <>
                    <p>
                      <b>{previa.n} reels</b> entre las <b>{previa.desde}</b> y las <b>{previa.hasta}</b>
                      {previa.paso ? `, uno cada ~${previa.paso >= 60 ? `${Math.floor(previa.paso / 60)} h ${previa.paso % 60} min` : `${previa.paso} min`}` : ""}.
                    </p>
                    {pendientesDe(dia).length > 0 && <p className="text-xs text-crema/60">Incluye los {pendientesDe(dia).length} que ya estaban: se reparten todos de nuevo.</p>}
                    {config.variacion && <p className="text-xs text-crema/60">Cada horario se corre unos minutos al azar.</p>}
                    {redes.tk && (redes.ig || redes.fb) && (
                      <p className="text-xs text-crema/60">
                        {previa.n > 15 ? "Los primeros 15 del día salen también en TikTok." : "Todos salen también en TikTok."}
                      </p>
                    )}
                    {redes.tk && !redes.ig && !redes.fb && <p className="text-xs text-crema/60">Solo TikTok: entran hasta 15 por día.</p>}
                  </>
                )}
                {previa.n > 25 && <p className="text-xs text-durazno">Ojo: Instagram deja publicar hasta 50 reels por API cada 24 h.</p>}
              </div>
            ) : (
              <p className="mt-2 text-sm text-crema/60">Subí videos para ver cómo se reparten.</p>
            )}
            <Btn
              variant="accent"
              className="mt-4 w-full"
              disabled={busy || ningunaRed || !validos.length || validos.some((i) => i.estado === "leyendo") || (!!previa && "error" in previa)}
              onClick={programar}
            >
              {busy ? <Loader2 className="size-4 animate-spin" /> : <Clock className="size-4" />}
              {busy ? "Subiendo…" : `Programar ${validos.length || ""} reel${validos.length === 1 ? "" : "s"}`}
            </Btn>
            {msg && <p className="mt-2 text-sm text-durazno">{msg}</p>}
          </div>
        </div>
      </div>
    </div>
  );
}
