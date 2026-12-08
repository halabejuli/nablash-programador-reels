import { redirect } from "next/navigation";

export default async function Calendario({ searchParams }: { searchParams: Promise<{ dia?: string }> }) {
  const { dia } = await searchParams;
  redirect(dia ? `/?dia=${dia}` : "/");
}
