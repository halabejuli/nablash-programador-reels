"use client";
// Helpers que corren en el navegador: sacar cuadros del video y subirlo a Vercel Blob.

/** Saca 3 cuadros chicos (al 15%, 50% y 85% del video) para que Claude escriba el caption. */
export async function sacarFrames(file: File, ancho = 360): Promise<string[]> {
  const url = URL.createObjectURL(file);
  const v = document.createElement("video");
  v.muted = true;
  v.playsInline = true;
  v.preload = "auto";
  v.src = url;
  try {
    await new Promise<void>((ok, mal) => {
      v.onloadedmetadata = () => ok();
      v.onerror = () => mal(new Error(`No se pudo leer ${file.name}`));
      setTimeout(() => mal(new Error(`Tardó demasiado en leer ${file.name}`)), 20000);
    });
    const dur = isFinite(v.duration) && v.duration > 0 ? v.duration : 1;
    const alto = Math.round((ancho * (v.videoHeight || 16)) / (v.videoWidth || 9));
    const c = document.createElement("canvas");
    c.width = ancho;
    c.height = alto;
    const ctx = c.getContext("2d")!;
    const out: string[] = [];
    for (const p of [0.15, 0.5, 0.85]) {
      await new Promise<void>((ok) => {
        const fin = () => {
          v.removeEventListener("seeked", fin);
          ok();
        };
        v.addEventListener("seeked", fin);
        v.currentTime = Math.min(dur * p, Math.max(dur - 0.05, 0));
        setTimeout(fin, 5000);
      });
      ctx.drawImage(v, 0, 0, ancho, alto);
      out.push(c.toDataURL("image/jpeg", 0.72));
    }
    return out;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export const nuevoId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

const limpio = (n: string) =>
  n
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^\w.-]+/g, "_")
    .slice(-60);

/**
 * Sube el video directo del navegador a Vercel Blob:
 * 1) /api/upload da un token temporal (solo si la sesión es válida)
 * 2) PUT del archivo a la API de Blob, con barra de progreso.
 */
export async function subirVideo(id: string, file: File, onProgreso: (pct: number) => void): Promise<string> {
  const pathname = `reels/${id}-${limpio(file.name)}`;
  const tipoR2 = file.type || (/\.mov$/i.test(file.name) ? "video/quicktime" : "video/mp4");
  // Cloudflare R2 (si está conectado): el navegador sube directo con una URL firmada.
  const q = await fetch(`/api/upload?path=${encodeURIComponent(pathname)}&tipo=${encodeURIComponent(tipoR2)}`, { cache: "no-store" });
  const jq = await q.json().catch(() => ({}));
  if (!q.ok) throw new Error(jq.error || `no se pudo autorizar la subida (${q.status})`);
  if (jq.r2) {
    return new Promise((ok, mal) => {
      const xhr = new XMLHttpRequest();
      xhr.open("PUT", jq.put);
      xhr.setRequestHeader("content-type", tipoR2);
      xhr.upload.onprogress = (e) => e.lengthComputable && onProgreso(Math.round((e.loaded / e.total) * 100));
      xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? ok(jq.url) : mal(new Error(`error ${xhr.status} al subir a R2`)));
      xhr.onerror = () => mal(new Error("se cortó la conexión"));
      xhr.send(file);
    });
  }
  const r = await fetch("/api/upload", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ type: "blob.generate-client-token", payload: { pathname, clientPayload: null, multipart: false } }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.clientToken) throw new Error(j.error || `no se pudo autorizar la subida (${r.status})`);
  const tipo = file.type || (/\.mov$/i.test(file.name) ? "video/quicktime" : "video/mp4");

  return new Promise((ok, mal) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", `https://vercel.com/api/blob/?pathname=${encodeURIComponent(pathname)}`);
    xhr.setRequestHeader("authorization", `Bearer ${j.clientToken}`);
    xhr.setRequestHeader("x-api-version", "13");
    xhr.setRequestHeader("x-content-type", tipo);
    xhr.setRequestHeader("x-vercel-blob-access", "public");
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgreso(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => {
      try {
        const res = JSON.parse(xhr.responseText);
        if (xhr.status >= 200 && xhr.status < 300 && res.url) return ok(res.url);
        mal(new Error(res.error?.message || `error ${xhr.status}`));
      } catch {
        mal(new Error(`error ${xhr.status}`));
      }
    };
    xhr.onerror = () => mal(new Error("se cortó la conexión"));
    xhr.send(file);
  });
}

export const mb = (n: number) => `${(n / 1024 / 1024).toFixed(1)} MB`;
