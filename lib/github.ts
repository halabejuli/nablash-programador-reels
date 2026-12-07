import "server-only";
import { CaptionsFile, DEFAULT_CONFIG, Estado, LogFile, normalizeConfig } from "./tipos";

// La "base de datos" es la rama `datos` del repo. Cada cambio es un commit atómico:
// si otro (el publicador o Claude) commiteó en el medio, se vuelve a leer y se reintenta.

const REPO = process.env.GITHUB_REPO || "halabejuli/nablash-programador-reels";
const BRANCH = process.env.GITHUB_DATA_BRANCH || "datos";
const API = `https://api.github.com/repos/${REPO}`;

export const rawUrl = (path: string) => `https://raw.githubusercontent.com/${REPO}/${BRANCH}/${path}`;

function headers(extra: Record<string, string> = {}) {
  const t = process.env.GITHUB_TOKEN;
  if (!t) throw new Error("Falta GITHUB_TOKEN en Vercel.");
  return {
    authorization: `Bearer ${t}`,
    accept: "application/vnd.github+json",
    "x-github-api-version": "2022-11-28",
    "content-type": "application/json",
    ...extra,
  };
}

async function gh(path: string, init: RequestInit = {}) {
  const r = await fetch(`${API}${path}`, { ...init, headers: { ...headers(), ...(init.headers as any) }, cache: "no-store" });
  if (!r.ok) {
    const txt = await r.text().catch(() => "");
    const err = new Error(`GitHub ${r.status}: ${txt.slice(0, 200)}`) as Error & { status?: number };
    err.status = r.status;
    throw err;
  }
  return r.status === 204 ? null : r.json();
}

const vacio = (): Estado => ({ version: 1, config: { ...DEFAULT_CONFIG }, reels: [] });

async function headSha(): Promise<string | null> {
  try {
    const ref = await gh(`/git/ref/heads/${BRANCH}`);
    return ref.object.sha;
  } catch (e: any) {
    if (e.status === 404) return null;
    throw e;
  }
}

/** Lee un JSON de la rama en un commit dado (o en la punta). */
async function leerJSON<T>(path: string, ref: string, def: T): Promise<T> {
  try {
    const r = await fetch(`${API}/contents/${path}?ref=${ref}`, {
      headers: headers({ accept: "application/vnd.github.raw+json" }),
      cache: "no-store",
    });
    if (r.status === 404) return def;
    if (!r.ok) throw new Error(`GitHub ${r.status} leyendo ${path}`);
    return (await r.json()) as T;
  } catch (e) {
    if (e instanceof SyntaxError) return def;
    throw e;
  }
}

export async function leerTodo(): Promise<{ estado: Estado; captions: CaptionsFile; log: LogFile }> {
  const sha = await headSha();
  if (!sha) return { estado: vacio(), captions: {}, log: { reels: {} } };
  const [estado, captions, log] = await Promise.all([
    leerJSON<Estado>("estado.json", sha, vacio()),
    leerJSON<CaptionsFile>("captions.json", sha, {}),
    leerJSON<LogFile>("log.json", sha, { reels: {} }),
  ]);
  estado.config = normalizeConfig(estado.config);
  estado.reels ??= [];
  log.reels ??= {};
  return { estado, captions, log };
}

type Archivo = { path: string; base64?: string; texto?: string; borrar?: boolean };

async function crearBlob(a: Archivo) {
  const body = a.base64 != null ? { content: a.base64, encoding: "base64" } : { content: a.texto ?? "", encoding: "utf-8" };
  const b = await gh(`/git/blobs`, { method: "POST", body: JSON.stringify(body) });
  return b.sha as string;
}

async function enParalelo<T, R>(items: T[], n: number, fn: (x: T) => Promise<R>) {
  const out: R[] = new Array(items.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, items.length) }, async () => {
      while (i < items.length) {
        const k = i++;
        out[k] = await fn(items[k]);
      }
    })
  );
  return out;
}

/**
 * Aplica un cambio a estado.json (y opcionalmente sube/borra otros archivos) en un solo commit.
 * Los archivos extra (frames) se suben una sola vez aunque haya reintentos.
 */
export async function cambiar(mensaje: string, fn: (e: Estado) => Estado | void, extra: Archivo[] = []): Promise<Estado> {
  const extraShas = await enParalelo(extra.filter((a) => !a.borrar), 8, async (a) => ({ path: a.path, sha: await crearBlob(a) }));
  const borrar = extra.filter((a) => a.borrar).map((a) => a.path);

  for (let intento = 0; intento < 5; intento++) {
    const sha = await headSha();
    let estado: Estado;
    let baseTree: string | undefined;
    if (sha) {
      const commit = await gh(`/git/commits/${sha}`);
      baseTree = commit.tree.sha;
      estado = await leerJSON<Estado>("estado.json", sha, vacio());
    } else estado = vacio();
    estado.config = normalizeConfig(estado.config);
    estado.reels ??= [];

    const copia = structuredClone(estado);
    const nuevo = (fn(copia) as Estado) ?? copia;
    const estadoSha = await crearBlob({ path: "estado.json", texto: JSON.stringify(nuevo, null, 1) });

    const tree = [
      { path: "estado.json", mode: "100644", type: "blob", sha: estadoSha },
      ...extraShas.map((x) => ({ path: x.path, mode: "100644", type: "blob", sha: x.sha })),
      ...(sha ? borrar.map((p) => ({ path: p, mode: "100644", type: "blob", sha: null })) : []),
    ];
    let t: any;
    try {
      t = await gh(`/git/trees`, { method: "POST", body: JSON.stringify(baseTree ? { base_tree: baseTree, tree } : { tree }) });
    } catch (e: any) {
      // Borrar un archivo que no existe tira 422: reintentamos sin los borrados.
      if (e.status === 422 && borrar.length) {
        borrar.length = 0;
        continue;
      }
      throw e;
    }
    const c = await gh(`/git/commits`, {
      method: "POST",
      body: JSON.stringify({ message: mensaje, tree: t.sha, parents: sha ? [sha] : [] }),
    });
    try {
      if (sha) await gh(`/git/refs/heads/${BRANCH}`, { method: "PATCH", body: JSON.stringify({ sha: c.sha, force: false }) });
      else await gh(`/git/refs`, { method: "POST", body: JSON.stringify({ ref: `refs/heads/${BRANCH}`, sha: c.sha }) });
      return nuevo;
    } catch (e: any) {
      if (e.status === 422 || e.status === 409) continue; // alguien commiteó en el medio
      throw e;
    }
  }
  throw new Error("No se pudo guardar (muchos cambios a la vez). Probá de nuevo.");
}
