# Nablash · Programador de reels

Subís los reels, elegís el día y se reparten solos entre las 7 y las 23 (configurable).
Se publican en Instagram y en la página de Facebook con un GitHub Action que corre cada 5 minutos.
Los captions los escribe Claude a pedido (ver `CLAUDE.md`).

## Piezas

| Pieza | Dónde | Qué hace |
|---|---|---|
| Web | Vercel | Subir videos (a Vercel Blob), elegir día, calendario, ajustes |
| Datos | rama `datos` de este repo | `estado.json`, `captions.json`, `log.json`, `frames/` |
| Publicador | `.github/workflows/publicar.yml` | Publica en IG + FB lo que ya tiene que salir y borra el video |

## Variables de la web (Vercel)

| Variable | Para qué |
|---|---|
| `APP_PASSWORD` | Contraseña para entrar |
| `GITHUB_TOKEN` | Token fine-grained de GitHub con *Contents: Read and write* solo sobre este repo |
| `BLOB_READ_WRITE_TOKEN` | Se carga solo al conectar un Blob store en Vercel → Storage |

## Secretos del publicador (GitHub → Settings → Secrets → Actions)

| Secreto | Para qué |
|---|---|
| `META_TOKEN` | Token de la página de Facebook (sin vencimiento) con permisos de publicar en IG y FB |
| `IG_USER_ID` | Id de la cuenta de Instagram profesional |
| `FB_PAGE_ID` | Id de la página de Facebook |
| `BLOB_READ_WRITE_TOKEN` | El mismo de Vercel, para borrar los videos ya publicados |

## Límites a tener en cuenta

- Instagram: 50 publicaciones por API cada 24 h. Facebook Reels: 30 por día.
- Vercel Blob (plan gratis): 1 GB guardado y 10 GB de descarga por mes. Cada reel se descarga una sola vez
  (lo baja el publicador y lo sube a Meta) y se borra al publicarse.
