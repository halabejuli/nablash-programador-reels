# Nablash · Programador de reels

Subís los reels, elegís el día y se reparten solos entre las 7 y las 23 (configurable).
- **Facebook**: apenas lo programás, el reel queda subido y **programado en Meta** (se ve en Business Suite).
- **Instagram**: la API no deja programar. Cada reel tiene un disparo puntual (Upstash QStash): 5 min antes se sube y se publica en el minuto exacto.
- **TikTok**: los primeros 15 reels de cada día, vía Buffer (plan gratis), a la hora exacta.
- El calendario muestra el estado real que devuelven Meta y Buffer y se actualiza solo cada 15 s.

Los captions salen del banco automático; Claude los escribe a medida a pedido (ver `CLAUDE.md`).

## Piezas

| Pieza | Dónde | Qué hace |
|---|---|---|
| Web | Vercel | Subir videos (Vercel Blob), calendario semana/mes/agenda, ajustes |
| Publicación | `lib/publicar.ts` + `/api/evento` | Pasos `sync` (programa FB en Meta y agenda), `prep` (IG 5 min antes), `pub` (hora exacta) |
| Agenda | Upstash QStash | Un mensaje con demora por paso de cada reel; nada corre "cada X minutos" |
| Datos | rama `datos` de este repo | `estado.json`, `captions.json`, `frames/` |

## Variables de la web (Vercel)

| Variable | Para qué |
|---|---|
| `APP_PASSWORD` | Contraseña para entrar |
| `GITHUB_TOKEN` | Token fine-grained de GitHub con *Contents: Read and write* solo sobre este repo |
| `BLOB_READ_WRITE_TOKEN` | Se carga solo al conectar un Blob store en Vercel → Storage |
| `QSTASH_URL`, `QSTASH_TOKEN`, `QSTASH_CURRENT_SIGNING_KEY`, `QSTASH_NEXT_SIGNING_KEY` | Upstash QStash desde el Marketplace de Vercel |
| `META_TOKEN` | Token de Meta con permisos de publicar en la página y en Instagram (si es de usuario, la web usa el de la página) |
| `FB_PAGE_ID` | Id de la página de Facebook. La cuenta de Instagram se lee de la página |
| `BUFFER_API_KEY`, `BUFFER_TIKTOK_CHANNEL` | API de Buffer y el canal de TikTok |

Las claves de Meta y Buffer se copian desde los secretos del repo con el workflow `Pasar claves a Vercel` (necesita el secreto `VERCEL_TOKEN`).

## Límites a tener en cuenta

- Instagram: 50 publicaciones por API cada 24 h. Facebook Reels: 30 por día. TikTok: ~15 por día por cuenta.
- Vercel Blob (plan gratis): 1 GB guardado y 10 GB de descarga por mes. Cada reel se descarga una sola vez
  (Meta, Instagram y Buffer lo bajan de la URL) y la web lo borra cuando ya salió en todas las redes.
