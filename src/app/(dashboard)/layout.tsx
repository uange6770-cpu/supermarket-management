import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { Sidebar } from "@/components/layout/sidebar";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();

  if (!session) {
    redirect("/login");
  }

  return (
    <div className="min-h-screen bg-neutral-50 flex">
      <Sidebar user={session.user} />
      <main className="flex-1 ml-64">
        <header className="h-16 border-b bg-white flex items-center px-6 sticky top-0 z-10">
          <h1 className="text-lg font-semibold">Supermarket Management</h1>
          <div className="ml-auto flex items-center gap-4">
            <span className="text-sm text-neutral-600">
              {session.user?.name}
            </span>
            <span className="text-xs bg-neutral-100 px-2 py-1 rounded">
              {session.user?.role}
            </span>
          </div>
        </header>
        <div className="p-6">{children}</div>
      </main>
    </div>
  );
}
