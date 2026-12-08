"use client";
import { useEffect, useRef, useState } from "react";
import { Check, Loader2, Plus, RefreshCw, Trash2 } from "lucide-react";
import { IconFB, IconIG, IconTK } from "@/components/redes";
import { useStore } from "@/components/store";
import { Btn, Card, PageTitle } from "@/components/ui";
import type { Config } from "@/lib/tipos";

export default function Ajustes() {
  const { config, call, loaded } = useStore();
  const [c, setC] = useState<Config>(config);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [ok, setOk] = useState(false);

  // El panel se actualiza solo cada 15 s: no pisar lo que estás editando, solo traer cambios reales.
  const cfgJson = JSON.stringify(config);
  const cambiado = useRef(false);
  useEffect(() => {
    if (!cambiado.current) setC(config);
  }, [cfgJson]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = <K extends keyof Config>(k: K, v: Config[K]) => {
    cambiado.current = true;
    setC((x) => ({ ...x, [k]: v }));
    setOk(false);
  };

  async function guardar() {
    setBusy(true);
    const e = await call("PUT", "/api/config", { config: c });
    setBusy(false);
    setMsg(e);
    setOk(!e);
    if (!e) cambiado.current = false;
  }

  return (
    <div className="mx-auto max-w-5xl">
      <Conexiones />
      <PageTitle title="Ajustes" sub="Horario de publicación, productos y caption de respaldo." />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Horario de publicación" help="Los reels de cada día se reparten dentro de esta ventana (hora Argentina).">
          <div className="flex items-center gap-3">
            <label className="flex-1">
              <span className="nb-label">Desde</span>
              <input type="time" value={c.inicio} onChange={(e) => set("inicio", e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-niebla/40 bg-white px-3" />
            </label>
            <label className="flex-1">
              <span className="nb-label">Hasta</span>
              <input type="time" value={c.fin} onChange={(e) => set("fin", e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-niebla/40 bg-white px-3" />
            </label>
          </div>
          <label className="mt-4 flex items-start gap-3 text-sm">
            <input type="checkbox" checked={c.variacion} onChange={(e) => set("variacion", e.target.checked)} className="mt-1 size-4 accent-terracota" />
            <span>
              <b>Variar unos minutos al azar</b>
              <br />
              <span className="text-pizarra">En vez de 7:20, 8:00, 8:40… queda 7:14, 8:06, 8:37… Se ve menos automático.</span>
            </span>
          </label>
          <label className="mt-3 flex items-start gap-3 text-sm">
            <input type="checkbox" checked={c.facebook} onChange={(e) => set("facebook", e.target.checked)} className="mt-1 size-4 accent-terracota" />
            <span>
              <b>Publicar también en Facebook</b>
              <br />
              <span className="text-pizarra">Cada reel queda programado de verdad en la página de Facebook (lo ves en Business Suite) para la misma hora que en Instagram.</span>
            </span>
          </label>
          <label className="mt-3 flex items-start gap-3 text-sm">
            <input type="checkbox" checked={c.tiktok} onChange={(e) => set("tiktok", e.target.checked)} className="mt-1 size-4 accent-terracota" />
            <span>
              <b>Publicar también en TikTok</b>
              <br />
              <span className="text-pizarra">Los primeros 15 reels de cada día salen también en TikTok (vía Buffer), a la misma hora. TikTok no deja más de unos 15 por día.</span>
            </span>
          </label>
          {c.tiktok && (
            <label className="mt-3 ml-7 flex items-start gap-3 text-sm">
              <input type="checkbox" checked={c.tiktokIA} onChange={(e) => set("tiktokIA", e.target.checked)} className="mt-1 size-4 accent-terracota" />
              <span>
                <b>Marcar como contenido hecho con IA</b>
                <br />
                <span className="text-pizarra">TikTok pide avisar cuando el video está generado con IA. Dejalo prendido si los reels usan clips de IA.</span>
              </span>
            </label>
          )}
        </Card>

        <Card title="Productos" help="La palabra es la que la gente comenta para recibir el link (va en el CTA del caption).">
          <div className="space-y-2">
            {c.productos.map((p, i) => (
              <div key={i} className="flex gap-2">
                <input
                  value={p.nombre}
                  placeholder="Producto"
                  onChange={(e) => set("productos", c.productos.map((x, j) => (j === i ? { ...x, nombre: e.target.value } : x)))}
                  className="h-10 min-w-0 flex-1 rounded-lg border border-niebla/40 bg-white px-3 text-sm"
                />
                <input
                  value={p.palabra}
                  placeholder="PALABRA"
                  onChange={(e) => set("productos", c.productos.map((x, j) => (j === i ? { ...x, palabra: e.target.value.toUpperCase() } : x)))}
                  className="h-10 w-28 rounded-lg border border-niebla/40 bg-white px-3 text-sm font-semibold uppercase"
                />
                <button onClick={() => set("productos", c.productos.filter((_, j) => j !== i))} className="px-1 text-niebla hover:text-terracota" title="Sacar">
                  <Trash2 className="size-4" />
                </button>
              </div>
            ))}
          </div>
          <button onClick={() => set("productos", [...c.productos, { nombre: "", palabra: "" }])} className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-terracota">
            <Plus className="size-4" /> Agregar producto
          </button>
        </Card>

        <Card
          title="Banco de captions"
          help="Cada reel nuevo recibe uno de estos captions al programarlo: primero los menos usados y nunca dos iguales el mismo día. Separalos con una línea que tenga solo ---. {PALABRA} se cambia por la del producto."
          className="lg:col-span-2"
        >
          {c.productos.length === 0 && <p className="text-sm text-pizarra">Cargá un producto para armar su banco.</p>}
          <div className="space-y-5">
            {c.productos
              .filter((p) => p.nombre.trim())
              .map((p) => {
                const lista = c.banco[p.nombre] ?? [];
                return (
                  <div key={p.nombre}>
                    <div className="mb-1 flex items-center justify-between">
                      <span className="text-sm font-semibold">{p.nombre}</span>
                      <span className="text-xs text-pizarra">{lista.length} captions</span>
                    </div>
                    <textarea
                      defaultValue={lista.join("\n---\n")}
                      key={`${p.nombre}-${lista.length}`}
                      onBlur={(e) =>
                        set("banco", {
                          ...c.banco,
                          [p.nombre]: e.target.value
                            .split(/\n\s*---\s*\n/)
                            .map((t) => t.trim())
                            .filter(Boolean),
                        })
                      }
                      rows={12}
                      className="w-full rounded-lg border border-niebla/40 bg-white p-3 font-mono text-xs leading-relaxed"
                      placeholder={"Primer caption\n---\nSegundo caption"}
                    />
                  </div>
                );
              })}
          </div>
        </Card>

        <Card title="Caption de respaldo" help="Solo se usa si el producto no tiene banco de captions. {PALABRA} se cambia por la del producto." className="lg:col-span-2">
          <textarea value={c.respaldo} onChange={(e) => set("respaldo", e.target.value)} rows={5} className="w-full rounded-lg border border-niebla/40 bg-white p-3 text-sm" />
        </Card>
      </div>

      <div className="mt-6 flex items-center gap-3">
        <Btn variant="accent" onClick={guardar} disabled={busy || !loaded}>
          {busy ? <Loader2 className="size-4 animate-spin" /> : ok ? <Check className="size-4" /> : null} {ok ? "Guardado" : "Guardar ajustes"}
        </Btn>
        {msg && <span className="text-sm text-terracota">{msg}</span>}
      </div>

    </div>
  );
}

type Salud = {
  meta: { ok: boolean; pagina?: string; instagram?: string; vence?: string | null; error?: string };
  tiktok: { ok: boolean; cuenta?: string; error?: string };
  agenda: boolean;
};

function Conexiones() {
  const [s, setS] = useState<Salud | null>(null);
  const [cargando, setCargando] = useState(true);
  const probar = async () => {
    setCargando(true);
    try {
      const r = await fetch("/api/conexiones", { cache: "no-store" });
      setS(await r.json());
    } catch {}
    setCargando(false);
  };
  useEffect(() => {
    probar();
  }, []);
  const filas = [
    { Icon: IconIG, n: "Instagram", ok: !!s?.meta.ok, det: s?.meta.instagram ? `@${s.meta.instagram}` : s?.meta.error },
    { Icon: IconFB, n: "Facebook", ok: !!s?.meta.pagina, det: s?.meta.pagina ?? s?.meta.error },
    { Icon: IconTK, n: "TikTok (Buffer)", ok: !!s?.tiktok.ok, det: s?.tiktok.cuenta ?? s?.tiktok.error },
  ];
  return (
    <Card className="mb-8">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold">Conexiones (prueba en vivo)</h2>
        <button onClick={probar} className="inline-flex items-center gap-1 text-xs font-semibold text-terracota">
          <RefreshCw className={`size-3.5 ${cargando ? "animate-spin" : ""}`} /> Probar de nuevo
        </button>
      </div>
      <div className="grid gap-2 sm:grid-cols-3">
        {filas.map(({ Icon, n, ok, det }) => (
          <div key={n} className="flex items-center gap-3 rounded-xl border border-niebla/25 bg-white/70 px-3 py-2.5">
            <span className={`grid size-8 place-items-center rounded-full ${cargando ? "bg-arena text-pizarra" : ok ? "bg-emerald-700 text-white" : "bg-terracota text-crema"}`}>
              <Icon className="size-4" />
            </span>
            <div className="min-w-0">
              <div className="text-sm font-semibold">{n}</div>
              <div className="truncate text-xs text-pizarra" title={det}>
                {cargando ? "Probando…" : det || (ok ? "Conectado" : "Sin conectar")}
              </div>
            </div>
          </div>
        ))}
      </div>
      {s?.meta.vence && (
        <p className="mt-2 text-xs text-terracota">La conexión con Meta vence el {new Date(s.meta.vence).toLocaleDateString("es-AR")}. Antes de esa fecha hay que renovarla.</p>
      )}
    </Card>
  );
}
