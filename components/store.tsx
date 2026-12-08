"use client";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { Config, DEFAULT_CONFIG, ReelVista } from "@/lib/tipos";

type Datos = {
  config: Config;
  reels: ReelVista[];
  conexiones: { meta: boolean; tiktok: boolean };
  revisado: string | null; // última vez que se le preguntó a Meta/Buffer
  repo: string;
};

type Ctx = Datos & {
  loaded: boolean;
  error: string;
  refresh: (vivo?: boolean) => Promise<void>;
  verificar: (ids: string[]) => Promise<void>;
  /** Llama a la API; si sale bien actualiza todo con la respuesta. Devuelve el mensaje de error o "". */
  call: (method: string, url: string, body?: unknown) => Promise<string>;
};

const C = createContext<Ctx | null>(null);
export const useStore = () => useContext(C)!;

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [d, setD] = useState<Datos>({ config: DEFAULT_CONFIG, reels: [], conexiones: { meta: false, tiktok: false }, revisado: null, repo: "" });
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const ocupado = useRef(false);

  const recibir = useCallback(async (r: Response) => {
    if (r.status === 401) {
      window.location.href = "/login";
      return "Sesión vencida";
    }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return (j.error as string) || "Algo salió mal. Probá de nuevo.";
    setD((x) => ({ ...x, ...j }));
    setLoaded(true);
    setError("");
    return "";
  }, []);

  const refresh = useCallback(
    async (vivo = false) => {
      if (ocupado.current) return;
      ocupado.current = true;
      try {
        const msg = await recibir(await fetch(vivo ? "/api/vivo" : "/api/estado", { cache: "no-store" }));
        if (msg) setError(msg);
      } catch {
        setError("Sin conexión. Reintentando…");
      } finally {
        ocupado.current = false;
      }
    },
    [recibir]
  );

  const verificar = useCallback(
    async (ids: string[]) => {
      try {
        await recibir(await fetch(`/api/vivo?ids=${ids.join(",")}`, { cache: "no-store" }));
      } catch {}
    },
    [recibir]
  );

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

  // En vivo: cada 15 s se le pregunta a Meta y Buffer; si hay reels programándose, cada 4 s.
  const programando = d.reels.some((r) => r.estadoReel === "programando" || r.estadoReel === "publicando");
  useEffect(() => {
    refresh(true);
  }, [refresh]);
  useEffect(() => {
    const t = setInterval(() => document.visibilityState === "visible" && refresh(true), programando ? 4000 : 15000);
    const vis = () => document.visibilityState === "visible" && refresh(true);
    document.addEventListener("visibilitychange", vis);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", vis);
    };
  }, [refresh, programando]);

  return <C.Provider value={{ ...d, loaded, error, refresh, verificar, call }}>{children}</C.Provider>;
}
