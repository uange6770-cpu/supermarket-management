import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatCurrency, formatDate } from "@/lib/utils";

export default async function PurchasesReportPage({
  searchParams,
}: {
  searchParams: Promise<{ dateFrom?: string; dateTo?: string }>;
}) {
  const session = await auth();

  if (!session) {
    redirect("/login");
  }

  const { dateFrom, dateTo } = await searchParams;

  const dateFilter: Record<string, Date> = {};
  if (dateFrom) {
    const from = new Date(dateFrom);
    from.setHours(0, 0, 0, 0);
    dateFilter.gte = from;
  }
  if (dateTo) {
    const to = new Date(dateTo);
    to.setHours(23, 59, 59, 999);
    dateFilter.lte = to;
  }

  const where = Object.keys(dateFilter).length > 0 ? { createdAt: dateFilter } : {};

  const [purchases, summary, supplierBreakdown] = await Promise.all([
    prisma.purchase.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: {
        supplier: { select: { name: true } },
        items: {
          include: { product: { select: { name: true } } },
        },
      },
    }),
    prisma.purchase.aggregate({
      where,
      _sum: { totalCost: true },
      _count: true,
    }),
    prisma.$queryRaw`
      SELECT s.name as "supplierName", COUNT(*) as count, SUM(p."totalCost") as total
      FROM purchases p
      JOIN suppliers s ON p."supplierId" = s.id
      ${Object.keys(dateFilter).length > 0 ? prisma.$queryRaw`WHERE p."createdAt" >= ${dateFilter.gte || new Date(0)} AND p."createdAt" <= ${dateFilter.lte || new Date()}` : prisma.$queryRaw``}
      GROUP BY s.name
      ORDER BY total DESC
    ` as Promise<{ supplierName: string; count: bigint; total: bigint }[]>,
  ]);

  const totalPurchases = Number(summary._sum.totalCost || 0);
  const totalOrders = summary._count;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-neutral-900">Purchases Report</h2>
        <p className="text-neutral-500">Track purchase orders and supplier costs</p>
      </div>

      <form className="flex flex-wrap items-end gap-4" method="GET">
        <div>
          <label className="block text-sm font-medium text-neutral-700 mb-1">From</label>
          <input
            type="date"
            name="dateFrom"
            defaultValue={dateFrom || ""}
            className="flex h-10 rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-neutral-700 mb-1">To</label>
          <input
            type="date"
            name="dateTo"
            defaultValue={dateTo || ""}
            className="flex h-10 rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm"
          />
        </div>
        <button
          type="submit"
          className="inline-flex items-center justify-center h-10 px-4 py-2 rounded-md bg-neutral-900 text-neutral-50 text-sm font-medium hover:bg-neutral-900/90"
        >
          Filter
        </button>
        <a
          href="/reports/purchases"
          className="inline-flex items-center justify-center h-10 px-4 py-2 rounded-md border border-neutral-200 bg-white text-sm font-medium hover:bg-neutral-100"
        >
          Reset
        </a>
      </form>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Total Purchases</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatCurrency(totalPurchases)}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Total Orders</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalOrders}</div>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Spending by Supplier</CardTitle>
          </CardHeader>
          <CardContent>
            {supplierBreakdown.length === 0 ? (
              <p className="text-neutral-500 text-sm">No purchase data</p>
            ) : (
              <div className="space-y-4">
                {supplierBreakdown.map((s) => {
                  const total = Number(s.total);
                  const pct = totalPurchases > 0 ? (total / totalPurchases) * 100 : 0;
                  return (
                    <div key={s.supplierName}>
                      <div className="flex items-center justify-between text-sm mb-1">
                        <div className="flex items-center gap-2">
                          <span className="font-medium">{s.supplierName}</span>
                          <span className="text-neutral-500">{Number(s.count)} orders</span>
                        </div>
                        <span className="font-medium">{formatCurrency(total)}</span>
                      </div>
                      <div className="w-full bg-neutral-100 rounded-full h-2">
                        <div
                          className="bg-green-500 h-2 rounded-full transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">All Purchases ({purchases.length})</CardTitle>
          </CardHeader>
          <CardContent>
            {purchases.length === 0 ? (
              <p className="text-neutral-500 text-sm">No purchases found</p>
            ) : (
              <div className="overflow-x-auto max-h-96 overflow-y-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b">
                      <th className="text-left p-2 font-medium">Date</th>
                      <th className="text-left p-2 font-medium">Supplier</th>
                      <th className="text-left p-2 font-medium">Invoice</th>
                      <th className="text-right p-2 font-medium">Total</th>
                      <th className="text-left p-2 font-medium">Status</th>
                      <th className="text-left p-2 font-medium">Payment</th>
                    </tr>
                  </thead>
                  <tbody>
                    {purchases.map((purchase) => (
                      <tr key={purchase.id} className="border-b last:border-0 hover:bg-neutral-50">
                        <td className="p-2 text-xs">{formatDate(purchase.createdAt)}</td>
                        <td className="p-2">{purchase.supplier.name}</td>
                        <td className="p-2 text-xs font-mono">{purchase.invoiceNo || "—"}</td>
                        <td className="p-2 text-right font-medium">{formatCurrency(Number(purchase.totalCost))}</td>
                        <td className="p-2">
                          <Badge
                            variant={
                              purchase.status === "RECEIVED"
                                ? "success"
                                : purchase.status === "CANCELLED"
                                ? "destructive"
                                : "secondary"
                            }
                          >
                            {purchase.status}
                          </Badge>
                        </td>
                        <td className="p-2">
                          <Badge
                            variant={
                              purchase.paymentStatus === "PAID"
                                ? "success"
                                : purchase.paymentStatus === "CANCELLED"
                                ? "destructive"
                                : "warning"
                            }
                          >
                            {purchase.paymentStatus}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
