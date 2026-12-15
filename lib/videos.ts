import "server-only";
import { del } from "@vercel/blob";
import { esDeR2, r2Borrar } from "./r2";

/** Borra videos estén donde estén (R2 o Vercel Blob). */
export async function borrarVideos(urls: string[]) {
  const r2 = urls.filter(esDeR2);
  const blob = urls.filter((u) => !esDeR2(u));
  await Promise.all([r2.length ? r2Borrar(r2) : null, blob.length ? del(blob) : null]);
}
