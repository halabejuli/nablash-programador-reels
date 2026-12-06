"use client";
// Helpers que corren en el navegador: sacar cuadros del video y subirlo a Vercel Blob.
import { upload } from "@vercel/blob/client";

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

export async function subirVideo(id: string, file: File, onProgreso: (pct: number) => void) {
  const b = await upload(`reels/${id}-${limpio(file.name)}`, file, {
    access: "public",
    handleUploadUrl: "/api/upload",
    multipart: file.size > 20 * 1024 * 1024,
    onUploadProgress: (e) => onProgreso(e.percentage),
  });
  return b.url;
}

export const mb = (n: number) => `${(n / 1024 / 1024).toFixed(1)} MB`;
