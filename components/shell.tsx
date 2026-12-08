"use client";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { CalendarDays, LogOut, Plus, Settings } from "lucide-react";
import { useStore } from "./store";
import { MiniCal } from "./minical";
import { IconFB, IconIG, IconTK } from "./redes";
import { hoyAR } from "@/lib/horarios";

const NAV = [
  { href: "/", label: "Calendario", icon: CalendarDays },
  { href: "/ajustes", label: "Ajustes", icon: Settings },
];

function hace(iso: string | null, ahora: number) {
  if (!iso) return "";
  const s = Math.max(0, Math.round((ahora - new Date(iso).getTime()) / 1000));
  return s < 60 ? `hace ${s} s` : `hace ${Math.round(s / 60)} min`;
}

function Lateral({ canLogout }: { canLogout: boolean }) {
  const path = usePathname();
  const router = useRouter();
  const q = useSearchParams();
  const { error, loaded, revisado, conexiones } = useStore();
  const [ahora, setAhora] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setAhora(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const dia = q.get("dia") || hoyAR().dia;

  const logout = async () => {
    await fetch("/api/logout", { method: "POST" });
    window.location.href = "/login";
  };

  const vivo = loaded && !error && revisado && ahora - new Date(revisado).getTime() < 60000;

  return (
    <aside className="sticky top-0 z-30 flex flex-col border-b border-niebla/20 bg-white/70 backdrop-blur md:h-screen md:w-[264px] md:shrink-0 md:border-r md:border-b-0">
      <div className="flex items-center justify-between gap-3 px-5 pt-4 pb-3 md:pt-6">
        <Link href="/" className="flex items-center gap-3">
          <img src="/isotipo.png" alt="" className="size-9 rounded-full bg-petroleo" />
          <div>
            <div className="text-sm font-bold tracking-[0.3em] text-petroleo">NABLASH</div>
            <div className="text-[11px] text-pizarra">Programador de reels</div>
          </div>
        </Link>
      </div>
      <div className="px-4 pb-3">
        <Link
          href={`/programar?dia=${dia >= hoyAR().dia ? dia : hoyAR().dia}`}
          className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-terracota text-sm font-semibold text-crema shadow-[0_10px_30px_-12px_rgba(154,82,51,.9)] transition hover:brightness-110"
        >
          <Plus className="size-4" /> Programar reels
        </Link>
      </div>
      <nav className="flex gap-1 overflow-x-auto px-3 pb-3 md:block md:space-y-0.5">
        {NAV.map(({ href, label, icon: Icon }) => {
          const active = href === "/" ? path === "/" : path.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              className={`flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
                active ? "bg-petroleo text-crema" : "text-pizarra hover:bg-arena/70 hover:text-petroleo"
              }`}
            >
              <Icon className="size-4" />
              {label}
            </Link>
          );
        })}
      </nav>
      <div className="hidden border-t border-niebla/15 px-4 py-4 md:block">
        <MiniCal dia={dia} onDia={(d) => router.push(`/?dia=${d}`)} />
      </div>
      <div className="mt-auto hidden space-y-2.5 border-t border-niebla/15 p-4 text-xs text-pizarra md:block">
        <div className="flex items-center gap-2">
          <span className="relative flex size-2">
            {vivo && <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-500 opacity-60" />}
            <span className={`relative inline-flex size-2 rounded-full ${vivo ? "bg-emerald-500" : error ? "bg-terracota" : "bg-niebla"}`} />
          </span>
          {error ? "Sin conexión" : vivo ? `En vivo · revisado ${hace(revisado, ahora)}` : "Conectando…"}
        </div>
        <div className="flex items-center gap-3">
          {[
            { ok: conexiones.meta, Icon: IconIG, n: "Instagram" },
            { ok: conexiones.meta, Icon: IconFB, n: "Facebook" },
            { ok: conexiones.tiktok, Icon: IconTK, n: "TikTok" },
          ].map(({ ok, Icon, n }) => (
            <span key={n} title={`${n}: ${ok ? "conectado" : "sin conectar"}`} className={`flex items-center gap-1 ${ok ? "text-petroleo" : "text-terracota"}`}>
              <Icon className="size-3.5" />
              <span className={`size-1.5 rounded-full ${ok ? "bg-emerald-500" : "bg-terracota"}`} />
            </span>
          ))}
          {canLogout && (
            <button onClick={logout} className="ml-auto flex items-center gap-1 hover:text-petroleo" title="Cerrar sesión">
              <LogOut className="size-3.5" /> Salir
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}

export function Shell({ children, canLogout }: { children: React.ReactNode; canLogout: boolean }) {
  const { error } = useStore();
  return (
    <div className="min-h-screen md:flex">
      <Suspense>
        <Lateral canLogout={canLogout} />
      </Suspense>
      <main className="min-w-0 flex-1 px-4 py-5 md:px-8 md:py-7">
        {error && <div className="mb-4 rounded-lg border border-durazno bg-durazno/20 px-4 py-2 text-sm text-terracota">{error}</div>}
        <Suspense>{children}</Suspense>
      </main>
    </div>
  );
}
