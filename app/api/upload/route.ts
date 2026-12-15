import { NextResponse } from "next/server";
import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { isAuthed } from "@/lib/auth";
import { r2Conectado, r2UrlSubida } from "@/lib/r2";

/** Si R2 está conectado, devuelve una URL firmada para subir el video directo ahí. */
export async function GET(request: Request) {
  if (!(await isAuthed())) return NextResponse.json({ error: "Sesión vencida. Volvé a entrar." }, { status: 401 });
  if (!r2Conectado()) return NextResponse.json({ r2: false });
  const q = new URL(request.url).searchParams;
  const path = q.get("path") ?? "";
  const tipo = q.get("tipo") ?? "video/mp4";
  if (!/^reels\/[\w.-]+$/.test(path)) return NextResponse.json({ error: "Nombre de archivo inválido" }, { status: 400 });
  return NextResponse.json({ r2: true, ...(await r2UrlSubida(path, tipo)) });
}

// Los videos van directo del navegador a Vercel Blob (sin pasar por la función, sin límite de 4.5 MB).
export async function POST(request: Request) {
  const body = (await request.json()) as HandleUploadBody;
  try {
    const json = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async () => {
        if (!(await isAuthed())) throw new Error("Sesión vencida. Volvé a entrar.");
        return {
          allowedContentTypes: ["video/mp4", "video/quicktime", "video/webm", "video/x-m4v"],
          maximumSizeInBytes: 1024 * 1024 * 1024,
          addRandomSuffix: true,
        };
      },
    });
    return NextResponse.json(json);
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
