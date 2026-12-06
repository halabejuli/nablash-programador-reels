"use client";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { Config, DEFAULT_CONFIG, ReelVista } from "@/lib/tipos";

type Datos = { config: Config; reels: ReelVista[]; ultimaCorrida: string | null; aviso: string | null; repo: string };

type Ctx = Datos & {
  loaded: boolean;
  error: string;
  refresh: () => Promise<void>;
  /** Llama a la API; si sale bien actualiza todo con la respuesta. Devuelve el mensaje de error o "". */
  call: (method: string, url: string, body?: unknown) => Promise<string>;
};

const C = createContext<Ctx | null>(null);
export const useStore = () => useContext(C)!;

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [d, setD] = useState<Datos>({ config: DEFAULT_CONFIG, reels: [], ultimaCorrida: null, aviso: null, repo: "" });
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");

  const recibir = useCallback(async (r: Response) => {
    if (r.status === 401) {
      window.location.href = "/login";
      return "Sesión vencida";
    }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return (j.error as string) || "Algo salió mal. Probá de nuevo.";
    setD(j);
    setLoaded(true);
    setError("");
    return "";
  }, []);

  const refresh = useCallback(async () => {
    try {
      const msg = await recibir(await fetch("/api/estado", { cache: "no-store" }));
      if (msg) setError(msg);
    } catch {
      setError("Sin conexión. Reintentando…");
    }
  }, [recibir]);

  const call = useCallback(
    async (method: string, url: string, body?: unknown) => {
      try {
        const r = await fetch(url, {
          method,
          headers: body ? { "content-type": "application/json" } : undefined,
          body: body ? JSON.stringify(body) : undefined,
        });
        return await recibir(r);
      } catch {
        return "Sin conexión. Probá de nuevo.";
      }
    },
    [recibir]
  );

  useEffect(() => {
    refresh();
    const t = setInterval(() => document.visibilityState === "visible" && refresh(), 30000);
    return () => clearInterval(t);
  }, [refresh]);

  return <C.Provider value={{ ...d, loaded, error, refresh, call }}>{children}</C.Provider>;
}
