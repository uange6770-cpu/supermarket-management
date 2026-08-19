import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatCurrency, formatDate } from "@/lib/utils";

export default async function SalesReportPage({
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

  const [sales, summary, paymentBreakdown, dailySales] = await Promise.all([
    prisma.sale.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: {
        user: { select: { name: true } },
        items: true,
      },
    }),
    prisma.sale.aggregate({
      where,
      _sum: { total: true, discount: true, tax: true },
      _count: true,
      _avg: { total: true },
    }),
    prisma.$queryRaw`
      SELECT "paymentMethod", COUNT(*) as count, SUM(total) as total
      FROM sales
      ${Object.keys(dateFilter).length > 0 ? prisma.$queryRaw`WHERE "createdAt" >= ${dateFilter.gte || new Date(0)} AND "createdAt" <= ${dateFilter.lte || new Date()}` : prisma.$queryRaw``}
      GROUP BY "paymentMethod"
      ORDER BY total DESC
    ` as Promise<{ paymentMethod: string; count: bigint; total: bigint }[]>,
    prisma.$queryRaw`
      SELECT DATE("createdAt") as date, COUNT(*) as count, SUM(total) as total
      FROM sales
      ${Object.keys(dateFilter).length > 0 ? prisma.$queryRaw`WHERE "createdAt" >= ${dateFilter.gte || new Date(0)} AND "createdAt" <= ${dateFilter.lte || new Date()}` : prisma.$queryRaw``}
      GROUP BY DATE("createdAt")
      ORDER BY date DESC
    ` as Promise<{ date: Date; count: bigint; total: bigint }[]>,
  ]);

  const totalSales = Number(summary._sum.total || 0);
  const totalTransactions = summary._count;
  const avgTransaction = Number(summary._avg.total || 0);
  const totalDiscount = Number(summary._sum.discount || 0);
  const totalTax = Number(summary._sum.tax || 0);

  const csvHeader = "Date,Total,Payment Method,Cashier\n";
  const csvRows = sales
    .map(
      (s) =>
        `"${new Date(s.createdAt).toISOString()}",${Number(s.total)},${s.paymentMethod},"${s.user.name}"`
    )
    .join("\n");
  const csvContent = csvHeader + csvRows;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-neutral-900">Sales Report</h2>
        <p className="text-neutral-500">Analyze your sales performance</p>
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
          href={`/reports/sales?dateFrom=${dateFrom || ""}&dateTo=${dateTo || ""}`}
          className="inline-flex items-center justify-center h-10 px-4 py-2 rounded-md border border-neutral-200 bg-white text-sm font-medium hover:bg-neutral-100"
        >
          Reset
        </a>
      </form>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Total Sales</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatCurrency(totalSales)}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Transactions</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalTransactions}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Avg Transaction</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatCurrency(avgTransaction)}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Total Discount</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-orange-600">{formatCurrency(totalDiscount)}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Total Tax</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatCurrency(totalTax)}</div>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="text-lg">Sales by Date</CardTitle>
              <button
                onClick={() => {
                  const blob = new Blob([csvContent], { type: "text/csv" });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = `sales-report-${dateFrom || "all"}-${dateTo || "all"}.csv`;
                  a.click();
                  URL.revokeObjectURL(url);
                }}
                className="inline-flex items-center justify-center h-8 px-3 rounded-md border border-neutral-200 bg-white text-xs font-medium hover:bg-neutral-100 cursor-pointer"
              >
                Export CSV
              </button>
            </div>
          </CardHeader>
          <CardContent>
            {dailySales.length === 0 ? (
              <p className="text-neutral-500 text-sm">No sales data</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b">
                      <th className="text-left p-2 font-medium">Date</th>
                      <th className="text-right p-2 font-medium">Transactions</th>
                      <th className="text-right p-2 font-medium">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dailySales.map((d) => (
                      <tr key={String(d.date)} className="border-b last:border-0">
                        <td className="p-2">{formatDate(d.date)}</td>
                        <td className="p-2 text-right">{Number(d.count)}</td>
                        <td className="p-2 text-right font-medium">{formatCurrency(Number(d.total))}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Payment Method Breakdown</CardTitle>
          </CardHeader>
          <CardContent>
            {paymentBreakdown.length === 0 ? (
              <p className="text-neutral-500 text-sm">No payment data</p>
            ) : (
              <div className="space-y-4">
                {paymentBreakdown.map((pb) => {
                  const total = Number(pb.total);
                  const pct = totalSales > 0 ? (total / totalSales) * 100 : 0;
                  return (
                    <div key={pb.paymentMethod}>
                      <div className="flex items-center justify-between text-sm mb-1">
                        <div className="flex items-center gap-2">
                          <Badge variant="secondary">{pb.paymentMethod}</Badge>
                          <span className="text-neutral-500">{Number(pb.count)} txns</span>
                        </div>
                        <span className="font-medium">{formatCurrency(total)}</span>
                      </div>
                      <div className="w-full bg-neutral-100 rounded-full h-2">
                        <div
                          className="bg-blue-500 h-2 rounded-full transition-all"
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
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">All Sales ({sales.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {sales.length === 0 ? (
            <p className="text-neutral-500 text-sm">No sales found for this period</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b">
                    <th className="text-left p-2 font-medium">Date</th>
                    <th className="text-left p-2 font-medium">Cashier</th>
                    <th className="text-right p-2 font-medium">Subtotal</th>
                    <th className="text-right p-2 font-medium">Discount</th>
                    <th className="text-right p-2 font-medium">Tax</th>
                    <th className="text-right p-2 font-medium">Total</th>
                    <th className="text-left p-2 font-medium">Payment</th>
                    <th className="text-left p-2 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {sales.map((sale) => (
                    <tr key={sale.id} className="border-b last:border-0 hover:bg-neutral-50">
                      <td className="p-2 text-xs">{formatDate(sale.createdAt)}</td>
                      <td className="p-2">{sale.user.name}</td>
                      <td className="p-2 text-right">{formatCurrency(Number(sale.subtotal))}</td>
                      <td className="p-2 text-right text-orange-600">{formatCurrency(Number(sale.discount))}</td>
                      <td className="p-2 text-right">{formatCurrency(Number(sale.tax))}</td>
                      <td className="p-2 text-right font-medium">{formatCurrency(Number(sale.total))}</td>
                      <td className="p-2">
                        <Badge variant="secondary">{sale.paymentMethod}</Badge>
                      </td>
                      <td className="p-2">
                        <Badge
                          variant={
                            sale.paymentStatus === "PAID"
                              ? "success"
                              : sale.paymentStatus === "CANCELLED"
                              ? "destructive"
                              : "warning"
                          }
                        >
                          {sale.paymentStatus}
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
  );
}
