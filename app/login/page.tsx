"use client";
import { useState } from "react";
import { Loader2, Lock } from "lucide-react";

export default function Login() {
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    const r = await fetch("/api/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ password: pw }),
    }).catch(() => null);
    setBusy(false);
    if (r?.ok) window.location.href = "/";
    else setErr(r?.status === 401 ? "La contraseña no es correcta." : "No se pudo conectar. Probá de nuevo.");
  }

  return (
    <main className="grid min-h-screen place-items-center p-6">
      <div className="nb-sidebar w-full max-w-sm rounded-2xl p-8 text-crema shadow-2xl">
        <div className="mb-8 flex items-center gap-3">
          <img src="/isotipo.png" alt="" className="size-10 rounded-full" />
          <div>
            <div className="text-sm font-semibold tracking-[0.35em]">NABLASH</div>
            <div className="text-xs text-crema/60">Programador de reels</div>
          </div>
        </div>
        <h1 className="text-2xl font-bold tracking-tight">Entrar</h1>
        <p className="mt-1 text-sm text-crema/70">Poné la contraseña del equipo.</p>
        <form onSubmit={submit} className="mt-6 space-y-3">
          <label className="block">
            <span className="sr-only">Contraseña</span>
            <div className="flex items-center gap-2 rounded-lg border border-crema/20 bg-crema/10 px-3 focus-within:border-durazno">
              <Lock className="size-4 text-crema/60" />
              <input
                type="password"
                autoFocus
                value={pw}
                onChange={(e) => setPw(e.target.value)}
                className="h-11 w-full bg-transparent text-base outline-none placeholder:text-crema/40"
                placeholder="Contraseña"
              />
            </div>
          </label>
          {err && <p className="text-sm text-durazno">{err}</p>}
          <button
            disabled={busy || !pw}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-crema font-semibold text-petroleo transition hover:bg-white disabled:opacity-60"
          >
            {busy && <Loader2 className="size-4 animate-spin" />} Entrar
          </button>
        </form>
      </div>
    </main>
  );
}
