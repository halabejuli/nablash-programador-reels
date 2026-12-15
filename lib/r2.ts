import "server-only";
// Videos en Cloudflare R2 (10 GB gratis, descargas sin costo). Si faltan las variables, se sigue usando Vercel Blob.
import { AwsClient } from "aws4fetch";

const env = () => ({
  cuenta: process.env.R2_ACCOUNT_ID?.trim(),
  key: process.env.R2_ACCESS_KEY_ID?.trim(),
  secret: process.env.R2_SECRET_ACCESS_KEY?.trim(),
  bucket: process.env.R2_BUCKET?.trim(),
  publico: process.env.R2_PUBLIC_URL?.trim().replace(/\/+$/, ""),
});

export const r2Conectado = () => Object.values(env()).every(Boolean);

function cliente() {
  const e = env();
  return { e, aws: new AwsClient({ accessKeyId: e.key!, secretAccessKey: e.secret!, service: "s3", region: "auto" }) };
}
const objeto = (e: ReturnType<typeof env>, path: string) => `https://${e.cuenta}.r2.cloudflarestorage.com/${e.bucket}/${path.split("/").map(encodeURIComponent).join("/")}`;

/** URL firmada para que el navegador suba el video directo a R2 (vale 1 hora). */
export async function r2UrlSubida(path: string, tipo: string) {
  const { e, aws } = cliente();
  const u = new URL(objeto(e, path));
  u.searchParams.set("X-Amz-Expires", "3600");
  const firmado = await aws.sign(new Request(u, { method: "PUT", headers: { "content-type": tipo } }), { aws: { signQuery: true } });
  return { put: firmado.url, url: `${e.publico}/${path}` };
}

export const esDeR2 = (url: string) => !!env().publico && url.startsWith(env().publico + "/");

export async function r2Borrar(urls: string[]) {
  const { e, aws } = cliente();
  await Promise.all(
    urls.map(async (url) => {
      const path = decodeURIComponent(url.slice(e.publico!.length + 1));
      const r = await aws.fetch(objeto(e, path), { method: "DELETE" });
      if (!r.ok && r.status !== 404) throw new Error(`R2 ${r.status}`);
    })
  );
}
