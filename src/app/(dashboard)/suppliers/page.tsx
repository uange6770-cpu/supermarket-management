import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import Link from "next/link";

export default async function SuppliersPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string }>;
}) {
  const session = await auth();

  if (!session) {
    redirect("/login");
  }

  const { search } = await searchParams;

  const where = search
    ? {
        OR: [
          { name: { contains: search, mode: "insensitive" as const } },
          { contactPerson: { contains: search, mode: "insensitive" as const } },
          { email: { contains: search, mode: "insensitive" as const } },
        ],
      }
    : {};

  const suppliers = await prisma.supplier.findMany({
    where,
    include: {
      _count: {
        select: { products: true },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-neutral-900">Suppliers</h2>
          <p className="text-neutral-500">Manage your suppliers</p>
        </div>
        {(session.user?.role === "ADMIN" || session.user?.role === "MANAGER") && (
          <Link href="/suppliers/new">
            <Button>Add Supplier</Button>
          </Link>
        )}
      </div>

      <div className="flex items-center gap-2">
        <form className="flex gap-2 w-full max-w-md" action="/suppliers">
          <input
            type="text"
            name="search"
            defaultValue={search || ""}
            placeholder="Search suppliers..."
            className="flex h-10 w-full rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm"
          />
          <Button type="submit" variant="outline">
            Search
          </Button>
        </form>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>All Suppliers ({suppliers.length})</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b">
                  <th className="text-left p-3 font-medium">Name</th>
                  <th className="text-left p-3 font-medium">Contact Person</th>
                  <th className="text-left p-3 font-medium">Phone</th>
                  <th className="text-left p-3 font-medium">Email</th>
                  <th className="text-left p-3 font-medium">Products</th>
                  <th className="text-left p-3 font-medium">Status</th>
                  <th className="text-left p-3 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {suppliers.map((supplier) => (
                  <tr key={supplier.id} className="border-b hover:bg-neutral-50">
                    <td className="p-3 font-medium">{supplier.name}</td>
                    <td className="p-3 text-neutral-500">
                      {supplier.contactPerson || "—"}
                    </td>
                    <td className="p-3 text-neutral-500">
                      {supplier.phone || "—"}
                    </td>
                    <td className="p-3 text-neutral-500">
                      {supplier.email || "—"}
                    </td>
                    <td className="p-3">
                      <span className="px-2 py-1 text-xs rounded-full bg-neutral-100">
                        {supplier._count.products}
                      </span>
                    </td>
                    <td className="p-3">
                      <Badge
                        variant={supplier.status === "active" ? "success" : "destructive"}
                      >
                        {supplier.status}
                      </Badge>
                    </td>
                    <td className="p-3">
                      <Link href={`/suppliers/${supplier.id}`}>
                        <Button variant="ghost" size="sm">Edit</Button>
                      </Link>
                    </td>
                  </tr>
                ))}
                {suppliers.length === 0 && (
                  <tr>
                    <td colSpan={7} className="p-3 text-center text-neutral-500">
                      No suppliers found
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
