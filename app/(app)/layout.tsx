import { redirect } from "next/navigation";
import { authEnabled, isAuthed } from "@/lib/auth";
import { StoreProvider } from "@/components/store";
import { Shell } from "@/components/shell";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  if (!(await isAuthed())) redirect("/login");
  return (
    <StoreProvider>
      <Shell canLogout={authEnabled()}>{children}</Shell>
    </StoreProvider>
  );
}
