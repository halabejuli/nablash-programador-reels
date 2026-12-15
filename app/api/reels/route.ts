import { cambiar, leerTodo } from "@/lib/github";
import { bloqueados, enHueco, fallo, guard, repartirDia, respuesta, sincronizar } from "@/lib/servidor";
import { aISO, aMin } from "@/lib/horarios";
import { elegirDelBanco, idsTiktok, type Reel, type Redes } from "@/lib/tipos";
import { deISO } from "@/lib/horarios";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

type Entrada = { id: string; nombre: string; url: string; size: number; producto: string; palabra: string; frames: string[] };

export async function POST(req: Request) {
  const g = await guard();
  if (g) return g;
  try {
    const { dia, hora, reels, redes } = (await req.json()) as { dia: string; hora?: string; reels: Entrada[]; redes?: Redes };
    if (redes && !redes.ig && !redes.fb && !redes.tk) throw new Error("Elegí al menos una red.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dia)) throw new Error("Elegí un día.");
    if (!reels?.length) throw new Error("No hay reels para programar.");
    if (hora && reels.length > 1) throw new Error("La hora a mano es solo para un reel suelto.");

    const { estado, captions } = await leerTodo();
    const fijos = bloqueados(estado);
    const extra = reels.flatMap((r) =>
      r.frames.slice(0, 4).map((b64, i) => ({ path: `frames/${r.id}-${i}.jpg`, base64: b64.replace(/^data:image\/\w+;base64,/, "") }))
    );

    const nuevo = await cambiar(
      `Programar ${reels.length} reel(s) para ${dia}`,
      (e) => {
        const ahora = new Date().toISOString();
        const nuevos: Reel[] = reels.map((r) => ({
          id: r.id,
          nombre: r.nombre,
          url: r.url,
          size: r.size,
          producto: r.producto,
          palabra: r.palabra,
          programado: ahora,
          frames: Math.min(r.frames.length, 4),
          creado: ahora,
          ...(redes ? { salen: { ig: !!redes.ig, fb: !!redes.fb, tk: !!redes.tk } } : {}),
        }));
        e.reels = e.reels.filter((x) => !nuevos.some((n) => n.id === x.id)).concat(nuevos);
        if (hora) {
          const iso = aISO(dia, aMin(hora));
          if (new Date(iso).getTime() < Date.now() + 60000) throw new Error("Esa hora ya pasó.");
          nuevos[0].programado = iso;
        } else if (nuevos.length === 1) {
          // Reel suelto: va al hueco más grande del día sin mover a los demás.
          enHueco(e, dia, nuevos[0].id);
        } else {
          repartirDia(e, dia, fijos, nuevos.map((n) => n.id));
        }
        // Si es solo TikTok, que no se pase del tope de 15 por día.
        if (redes && redes.tk && !redes.ig && !redes.fb) {
          const tk = idsTiktok(e.reels, e.config);
          const afuera = nuevos.filter((n) => !tk.has(n.id)).length;
          if (afuera) throw new Error(`TikTok deja 15 reels por día y ese día ya no entran ${afuera === nuevos.length ? "estos" : afuera}. Elegí otro día o repartilos en dos.`);
        }
        // Caption automático del banco del producto (sin repetir en el día, primero los menos usados).
        const porProducto = new Map<string, Reel[]>();
        for (const n of nuevos) porProducto.set(n.producto, [...(porProducto.get(n.producto) ?? []), n]);
        for (const [producto, lista] of porProducto) {
          const banco = e.config.banco[producto] ?? [];
          const usados = e.reels
            .filter((x) => x.producto === producto && x.captionAuto && !lista.includes(x))
            .map((x) => ({ texto: x.captionAuto!, dia: deISO(x.programado).dia }));
          const elegidos = elegirDelBanco(banco, usados, lista.map((n) => ({ dia: deISO(n.programado).dia })));
          lista.forEach((n, i) => elegidos[i] && (n.captionAuto = elegidos[i]));
        }
      },
      extra
    );
    // Facebook queda programado en Meta y se agenda Instagram/TikTok (también los del día que se movieron).
    await sincronizar(nuevo, nuevo.reels.filter((r) => deISO(r.programado).dia === dia && !fijos.has(r.id)).map((r) => r.id), captions);
    return await respuesta();
  } catch (e) {
    return fallo(e);
  }
}
