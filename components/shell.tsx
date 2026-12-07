"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarDays, LogOut, Settings, UploadCloud } from "lucide-react";
import { useStore } from "./store";

const NAV = [
  { href: "/", label: "Programar", icon: UploadCloud },
  { href: "/calendario", label: "Calendario", icon: CalendarDays },
  { href: "/ajustes", label: "Ajustes", icon: Settings },
];

export function Shell({ children, canLogout }: { children: React.ReactNode; canLogout: boolean }) {
  const path = usePathname();
  const { error, loaded, reels, ultimaCorrida, aviso } = useStore();
  const pendientes = reels.filter((r) => r.estadoReel === "listo" || r.estadoReel === "sin_caption").length;
  const vivo = !aviso && ultimaCorrida && Date.now() - new Date(ultimaCorrida).getTime() < 75 * 60000;

  const logout = async () => {
    await fetch("/api/logout", { method: "POST" });
    window.location.href = "/login";
  };

  return (
    <div className="min-h-screen md:flex">
      <aside className="nb-sidebar sticky top-0 z-20 flex flex-col text-crema md:h-screen md:w-60 md:shrink-0">
        <div className="px-5 pt-5 pb-3 md:pb-6">
          <Link href="/" className="flex items-center gap-3">
            <img src="/isotipo.png" alt="" className="size-9 rounded-full ring-1 ring-crema/25" />
            <div>
              <div className="text-sm font-semibold tracking-[0.35em]">NABLASH</div>
              <div className="text-xs text-crema/55">Programador de reels</div>
            </div>
          </Link>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-3 pb-3 md:block md:flex-1 md:space-y-1 md:overflow-visible md:pb-0">
          {NAV.map(({ href, label, icon: Icon }) => {
            const active = href === "/" ? path === "/" : path.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                className={`flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
                  active ? "nb-activo" : "text-crema/80 hover:bg-crema/10 hover:text-crema"
                }`}
              >
                <Icon className="size-4 shrink-0" />
                {label}
              </Link>
            );
          })}
        </nav>
        <div className="hidden space-y-2 border-t border-crema/10 p-4 text-xs text-crema/60 md:block">
          <div className="flex items-center gap-1.5">
            <span className={`size-2 rounded-full ${error ? "bg-durazno" : loaded ? "bg-emerald-400" : "bg-niebla"}`} />
            {error ? "Sin conexión" : loaded ? `${pendientes} reels en cola` : "Cargando…"}
          </div>
          <div className="flex items-center gap-1.5" title="El publicador revisa cada 5 minutos si hay reels para subir">
            <span className={`size-2 rounded-full ${vivo ? "bg-emerald-400" : "bg-durazno"}`} />
            {vivo ? "Publicador activo" : aviso ? "Falta una conexión (ver Ajustes)" : !ultimaCorrida ? "Publicador sin conectar" : "Publicador sin revisar hace rato"}
          </div>
          {canLogout && (
            <button onClick={logout} className="flex items-center gap-1 pt-1 hover:text-crema" title="Cerrar sesión">
              <LogOut className="size-3.5" /> Salir
            </button>
          )}
        </div>
      </aside>
      <main className="min-w-0 flex-1 px-4 py-6 md:px-10 md:py-9">
        <div className="mx-auto max-w-5xl">
          {error && <div className="mb-4 rounded-lg border border-durazno bg-durazno/20 px-4 py-2 text-sm text-terracota">{error}</div>}
          {children}
        </div>
      </main>
    </div>
  );
}
