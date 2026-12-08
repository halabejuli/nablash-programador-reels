# Programador de reels · Nablash

Web para programar reels en Instagram, Facebook y TikTok (TikTok vía Buffer: los primeros 15 de cada día). Joaquín (o Julián) sube la tanda, elige el día
y la web reparte los horarios. Facebook queda **programado de verdad en Meta** apenas se programa; Instagram y
TikTok se publican al minuto exacto con un disparo puntual de Upstash QStash por reel (`/api/evento`, ver `lib/publicar.ts`). Cada reel recibe solo un caption del **banco de captions** (Ajustes, `config.banco` por producto,
se guarda en `reel.captionAuto`). Claude escribe captions a medida **solo si se lo piden**, usando el plan de
Claude de ellos (no hay API de IA en ningún lado). Prioridad: `captionManual` > `captions.json` > `captionAuto` > respaldo.

## Dónde está cada cosa

- `main`: el código (Next.js en Vercel). Toda la publicación corre en Vercel (`lib/meta.ts`, `lib/buffer.ts`, `lib/publicar.ts`).
- Rama `datos` (la "base de datos", la lee y escribe la web por la API de GitHub):
  - `estado.json` → lo escribe **solo la web**: config, reels programados y qué pasó en cada red (`reel.fb`, `reel.ig`, `reel.tk`).
  - `captions.json` → lo escribe **solo Claude**: `{ "<id>": { "texto": "...", "fecha": "ISO" } }`.
  - `frames/<id>-0.jpg`, `-1.jpg`, `-2.jpg` → 3 cuadros de cada reel (15%, 50% y 85% del video).

Nunca edites `estado.json` a mano para escribir captions.

## Cuando el usuario dice "captions" (o "hacé los captions")

Hacelo entero, sin pedirle pasos:

1. Adjuntá el repo `halabejuli/nablash-programador-reels` con permiso de push y cloná la rama `datos`.
2. Pendientes = reels de `estado.json` que **no** tienen entrada en `captions.json`, **no** tienen
   `captionManual` y **no** están publicados en Instagram (no tienen `reel.ig`) y les faltan más de 10 minutos. Cuando cambia un caption, la web reprograma solo el reel en Facebook.
   Aunque tengan `captionAuto` del banco, si el usuario pide "captions" se escriben a medida igual.
   Si pide sumar captions al banco, se agregan en Ajustes de la web (o en `lib/banco.ts` para el banco inicial).
3. Para cada pendiente, mirá sus frames (`frames/<id>-0.jpg`… hasta `frames - 1`) con la herramienta
   de leer imágenes. Los videos no tienen voz (solo música), así que no hace falta audio.
4. Escribí el caption siguiendo la guía de abajo, usando `producto` y `palabra` del reel.
5. Agregá todo a `captions.json` (sin borrar lo que ya hay), un solo commit
   `Captions: N reels` y push a `datos` (si falla, `git pull --rebase` y de nuevo).
6. Respondé corto, en español: cuántos captions escribiste y para qué días. Si no había pendientes, decilo.

Gastá lo justo: no mires frames de reels que ya tienen caption y no generes variantes extra.

## Guía de estilo de los captions

Voseo argentino, tono de charla, nada de "experto en marketing". Sin hashtags. Respetar ANMAT:
nada de promesas exageradas.

Estructura fija:
1. **Gancho**: una situación cotidiana que se ve en el video (asado, mesa de Navidad, brindis de Año
   Nuevo, el que siempre se pelea con el corcho, la cara del que lo usa…). Una o dos frases cortas.
2. **Beneficio** en una frase concreta (un botón, sin fuerza, el corcho sale entero, en segundos).
3. **CTA de comentar** con la palabra del producto.
4. **Promos**: "Hasta 15% OFF en tu primera compra" y "Envío gratis a todo el país".

Hay dos formatos. Alterná entre los dos dentro de una misma tanda:

**Formato A (con emojis):**
```
El asado está listo y el vino sigue cerrado 🔥🍷
Con el sacacorchos eléctrico lo abre cualquiera de la mesa sin problemas.
🍷 Comentá VINO y te llega el link por privado, o entrá desde el link del perfil
🚚 Envío gratis a todo el país · Hasta 15% OFF en tu primera compra
```

**Formato B (limpio, en líneas sueltas):**
```
El asador ya tiene suficiente con la parrilla. Que el vino se abra solo.

Hasta 15% OFF en tu primera compra
Envío gratis a todo el país
Comentá VINO y te mando el link, o conseguilo desde el link de nuestro perfil
```

Más ganchos reales que funcionaron (para tomar el tono, no para copiarlos tal cual):
- "Navidad, la mesa lista, todos esperando… y vos peleando con el corcho 😅"
- "Si cada vez que abrís un vino terminás peleándote con el corcho, esto es para vos. Un botón y listo."
- "La mejor compra que vas a hacer para tu casa este año. Nunca más forcejeando con un corcho."
- "Es solo un sacacorchos eléctrico... hasta que ves la cara que pone cuando lo usa. Apoyás, apretás y el corcho sale entero."
- "Arrancá el año sin pelearte con el corcho. Un botón y a brindar."

Reglas para una tanda de muchos reels (12 a 24 el mismo día):
- Ningún gancho repetido ni con la misma idea dentro de la tanda; variá la situación.
- Que el gancho tenga que ver con lo que se ve en los frames de ese reel.
- El emoji del CTA en formato A va según el producto (🍷 para vino; elegí uno acorde para otros).
- La palabra a comentar es siempre la del reel (`palabra`), en mayúsculas.

## Desarrollo

`npm install && npm run build`. Variables: ver `.env.example` (web) y los secretos del repo para el
Action: `META_TOKEN` (token de página, sin vencimiento), `FB_PAGE_ID`, `BUFFER_API_KEY` (secreto) y
`BUFFER_TIKTOK_CHANNEL` (variable: id del canal de TikTok en Buffer).
