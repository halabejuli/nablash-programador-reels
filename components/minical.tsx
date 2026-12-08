"use client";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useMemo, useState, useEffect } from "react";
import { useStore } from "./store";
import { deISO, hoyAR } from "@/lib/horarios";

const DIAS = ["L", "M", "M", "J", "V", "S", "D"];

export function celdasMes(mes: string) {
  const [y, m] = mes.split("-").map(Number);
  const primero = new Date(Date.UTC(y, m - 1, 1));
  const offset = (primero.getUTCDay() + 6) % 7;
  return Array.from({ length: 42 }, (_, i) => new Date(Date.UTC(y, m - 1, 1 - offset + i)).toISOString().slice(0, 10));
}

export const nombreMes = (mes: string) => {
  const [y, m] = mes.split("-").map(Number);
  const s = new Date(Date.UTC(y, m - 1, 15)).toLocaleDateString("es-AR", { month: "long", year: "numeric", timeZone: "UTC" });
  return s.charAt(0).toUpperCase() + s.slice(1);
};

export const moverMes = (mes: string, n: number) => {
  const [y, m] = mes.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
};

/** Mini calendario del mes con un puntito en los días que tienen reels. */
export function MiniCal({ dia, onDia, oscuro = false }: { dia: string; onDia: (d: string) => void; oscuro?: boolean }) {
  const { reels } = useStore();
  const [mes, setMes] = useState(dia.slice(0, 7));
  useEffect(() => setMes(dia.slice(0, 7)), [dia]);
  const hoy = hoyAR().dia;
  const porDia = useMemo(() => {
    const m = new Map<string, { n: number; err: boolean; todos: boolean }>();
    for (const r of reels) {
      const d = deISO(r.programado).dia;
      const x = m.get(d) ?? { n: 0, err: false, todos: true };
      x.n++;
      if (r.estadoReel === "error" || r.estadoReel === "parcial") x.err = true;
      if (r.estadoReel !== "publicado") x.todos = false;
      m.set(d, x);
    }
    return m;
  }, [reels]);

  return (
    <div className="select-none">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-sm font-semibold">{nombreMes(mes)}</span>
        <div className="flex">
          <button onClick={() => setMes(moverMes(mes, -1))} className="grid size-7 place-items-center rounded-md hover:bg-arena/70" aria-label="Mes anterior">
            <ChevronLeft className="size-4" />
          </button>
          <button onClick={() => setMes(moverMes(mes, 1))} className="grid size-7 place-items-center rounded-md hover:bg-arena/70" aria-label="Mes siguiente">
            <ChevronRight className="size-4" />
          </button>
        </div>
      </div>
      <div className="grid grid-cols-7 text-center text-[10px] font-semibold text-niebla">
        {DIAS.map((d, i) => (
          <div key={i} className="py-1">
            {d}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-y-0.5 text-center text-xs">
        {celdasMes(mes).map((d) => {
          const x = porDia.get(d);
          const fuera = d.slice(0, 7) !== mes;
          const sel = d === dia;
          return (
            <button
              key={d}
              onClick={() => onDia(d)}
              className={`relative mx-auto grid size-8 place-items-center rounded-full transition ${
                sel ? "bg-petroleo font-bold text-crema" : d === hoy ? "font-bold text-terracota ring-1 ring-terracota/50" : fuera ? "text-niebla/50" : "hover:bg-arena/70"
              }`}
            >
              {Number(d.slice(8))}
              {x && (
                <span
                  className={`absolute bottom-0.5 size-1 rounded-full ${sel ? "bg-durazno" : x.err ? "bg-terracota" : x.todos ? "bg-emerald-600" : "bg-petroleo"}`}
                />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
