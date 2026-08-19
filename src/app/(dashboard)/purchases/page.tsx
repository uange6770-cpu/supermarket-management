import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { formatCurrency, formatDate } from "@/lib/utils";
import Link from "next/link";

const paymentStatusVariant: Record<string, "default" | "success" | "warning" | "destructive"> = {
  PAID: "success",
  PARTIAL: "warning",
  PENDING: "default",
  CANCELLED: "destructive",
};

const purchaseStatusVariant: Record<string, "default" | "success" | "warning" | "destructive"> = {
  RECEIVED: "success",
  ORDERED: "warning",
  DRAFT: "default",
  CANCELLED: "destructive",
};

export default async function PurchasesPage() {
  const session = await auth();

  if (!session) {
    redirect("/login");
  }

  const purchases = await prisma.purchase.findMany({
    include: {
      supplier: { select: { id: true, name: true } },
      items: { select: { id: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-neutral-900">Purchases</h2>
          <p className="text-neutral-500">Manage stock purchases and receiving</p>
        </div>
        {(session.user?.role === "ADMIN" || session.user?.role === "MANAGER") && (
          <Link href="/purchases/new">
            <Button>New Purchase</Button>
          </Link>
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>All Purchases ({purchases.length})</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b">
                  <th className="text-left p-3 font-medium">Invoice #</th>
                  <th className="text-left p-3 font-medium">Supplier</th>
                  <th className="text-left p-3 font-medium">Date</th>
                  <th className="text-left p-3 font-medium">Total Cost</th>
                  <th className="text-left p-3 font-medium">Payment</th>
                  <th className="text-left p-3 font-medium">Status</th>
                  <th className="text-left p-3 font-medium">Items</th>
                  <th className="text-left p-3 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {purchases.map((purchase) => (
                  <tr key={purchase.id} className="border-b hover:bg-neutral-50">
                    <td className="p-3 font-medium font-mono text-xs">
                      {purchase.invoiceNo}
                    </td>
                    <td className="p-3 text-neutral-500">
                      {purchase.supplier?.name || "—"}
                    </td>
                    <td className="p-3 text-neutral-500">
                      {formatDate(purchase.createdAt)}
                    </td>
                    <td className="p-3 font-medium">
                      {formatCurrency(Number(purchase.totalCost))}
                    </td>
                    <td className="p-3">
                      <Badge variant={paymentStatusVariant[purchase.paymentStatus]}>
                        {purchase.paymentStatus}
                      </Badge>
                    </td>
                    <td className="p-3">
                      <Badge variant={purchaseStatusVariant[purchase.status]}>
                        {purchase.status}
                      </Badge>
                    </td>
                    <td className="p-3">
                      <span className="px-2 py-1 text-xs rounded-full bg-neutral-100">
                        {purchase.items.length}
                      </span>
                    </td>
                    <td className="p-3">
                      <Link href={`/purchases/${purchase.id}`}>
                        <Button variant="ghost" size="sm">View</Button>
                      </Link>
                    </td>
                  </tr>
                ))}
                {purchases.length === 0 && (
                  <tr>
                    <td colSpan={8} className="p-3 text-center text-neutral-500">
                      No purchases found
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
