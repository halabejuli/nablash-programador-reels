# Nablash · Programador de reels

Subís los reels, elegís el día y se reparten solos entre las 7 y las 23 (configurable).
Se publican en Instagram y en la página de Facebook con un GitHub Action que corre cada 5 minutos.
Los primeros 15 reels de cada día también salen en TikTok, a través de Buffer (que ya está aprobado por TikTok).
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
| `BUFFER_API_KEY` | Clave de la API de Buffer (publish.buffer.com/settings/api) |
| `BUFFER_TIKTOK_CHANNEL` (variable) | Id del canal de TikTok en Buffer |
| `META_TOKEN` | Token de la página de Facebook (sin vencimiento) con permisos de publicar en IG y FB |
| `FB_PAGE_ID` | Id de la página de Facebook (variable del repo). La cuenta de Instagram se lee de la página |

## Límites a tener en cuenta

- Instagram: 50 publicaciones por API cada 24 h. Facebook Reels: 30 por día. TikTok: ~15 por día por cuenta.
- Vercel Blob (plan gratis): 1 GB guardado y 10 GB de descarga por mes. Cada reel se descarga una sola vez
  (lo baja el publicador y lo sube a Meta) y la web lo borra cuando ya salió en todas las redes.
