import "server-only";
// TikTok vía la API GraphQL de Buffer (plan gratis: se manda a la hora exacta con "shareNow").
const KEY = () => {
  const k = process.env.BUFFER_API_KEY;
  if (!k) throw new Error("Falta conectar Buffer (BUFFER_API_KEY) en Vercel.");
  return k;
};
export const bufferConectado = () => !!(process.env.BUFFER_API_KEY && process.env.BUFFER_TIKTOK_CHANNEL);

async function buffer(query: string, variables?: unknown) {
  const r = await fetch("https://api.buffer.com", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${KEY()}` },
    body: JSON.stringify({ query, variables }),
    cache: "no-store",
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.errors?.length) throw new Error(j.errors?.[0]?.message || `Buffer HTTP ${r.status}`);
  return j.data;
}

export async function tkEnviar(videoUrl: string, caption: string, ia: boolean): Promise<string> {
  const d = await buffer(
    `mutation Crear($input: CreatePostInput!) {
      createPost(input: $input) {
        ... on PostActionSuccess { post { id status } }
        ... on MutationError { message }
      }
    }`,
    {
      input: {
        channelId: process.env.BUFFER_TIKTOK_CHANNEL,
        text: caption.slice(0, 2200),
        schedulingType: "automatic",
        mode: "shareNow",
        assets: [{ video: { url: videoUrl } }],
        metadata: { tiktok: { isAiGenerated: ia } },
      },
    }
  );
  const res = d.createPost;
  if (!res?.post?.id) throw new Error(res?.message || "Buffer no aceptó el video");
  return res.post.id;
}

export async function tkVivo(id: string): Promise<{ status: string; link?: string; error?: string }> {
  const d = await buffer(`query Ver($input: PostInput!) { post(input: $input) { id status externalLink error { message } } }`, { input: { id } });
  return { status: d.post?.status ?? "desconocido", link: d.post?.externalLink || undefined, error: d.post?.error?.message };
}

export async function bufferSalud() {
  try {
    const d = await buffer(`query Canal($input: ChannelInput!) { channel(input: $input) { id name service } }`, { input: { id: process.env.BUFFER_TIKTOK_CHANNEL } });
    return { ok: !!d.channel?.id, cuenta: d.channel?.name as string | undefined };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}
