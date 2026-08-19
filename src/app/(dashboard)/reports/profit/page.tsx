import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCurrency } from "@/lib/utils";

export default async function ProfitReportPage({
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

  const saleItemWhere: Record<string, unknown> = {};
  if (Object.keys(dateFilter).length > 0) {
    saleItemWhere.sale = { createdAt: dateFilter };
  }

  const [productProfits, categoryProfits, overallSummary] = await Promise.all([
    prisma.$queryRaw`
      SELECT p.name as "productName", c.name as "categoryName",
        SUM(si.quantity) as "totalQuantity",
        SUM(si.total) as "totalRevenue",
        SUM(si."unitPrice" * si.quantity) as "totalCost",
        SUM(si.total - si."unitPrice" * si.quantity) as "totalProfit"
      FROM sale_items si
      JOIN products p ON si."productId" = p.id
      JOIN categories c ON p."categoryId" = c.id
      ${Object.keys(dateFilter).length > 0 ? prisma.$queryRaw`JOIN sales s ON si."saleId" = s.id WHERE s."createdAt" >= ${dateFilter.gte || new Date(0)} AND s."createdAt" <= ${dateFilter.lte || new Date()}` : prisma.$queryRaw``}
      GROUP BY p.name, c.name
      ORDER BY "totalProfit" DESC
    ` as Promise<{ productName: string; categoryName: string; totalQuantity: bigint; totalRevenue: bigint; totalCost: bigint; totalProfit: bigint }[]>,
    prisma.$queryRaw`
      SELECT c.name as "categoryName",
        SUM(si.quantity) as "totalQuantity",
        SUM(si.total) as "totalRevenue",
        SUM(si."unitPrice" * si.quantity) as "totalCost",
        SUM(si.total - si."unitPrice" * si.quantity) as "totalProfit"
      FROM sale_items si
      JOIN products p ON si."productId" = p.id
      JOIN categories c ON p."categoryId" = c.id
      ${Object.keys(dateFilter).length > 0 ? prisma.$queryRaw`JOIN sales s ON si."saleId" = s.id WHERE s."createdAt" >= ${dateFilter.gte || new Date(0)} AND s."createdAt" <= ${dateFilter.lte || new Date()}` : prisma.$queryRaw``}
      GROUP BY c.name
      ORDER BY "totalProfit" DESC
    ` as Promise<{ categoryName: string; totalQuantity: bigint; totalRevenue: bigint; totalCost: bigint; totalProfit: bigint }[]>,
    prisma.sale.aggregate({
      where: Object.keys(dateFilter).length > 0 ? { createdAt: dateFilter } : undefined,
      _sum: { total: true, discount: true, tax: true },
      _count: true,
    }),
  ]);

  const totalRevenue = Number(overallSummary._sum.total || 0);
  const totalDiscount = Number(overallSummary._sum.discount || 0);
  const totalTax = Number(overallSummary._sum.tax || 0);
  const totalCOGS = productProfits.reduce((sum, p) => sum + Number(p.totalCost || 0), 0);
  const totalProfit = productProfits.reduce((sum, p) => sum + Number(p.totalProfit || 0), 0);
  const profitMargin = totalRevenue > 0 ? (totalProfit / totalRevenue) * 100 : 0;

  const maxCategoryProfit =
    categoryProfits.length > 0
      ? Math.max(...categoryProfits.map((c) => Math.abs(Number(c.totalProfit || 0))))
      : 1;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-neutral-900">Profit Report</h2>
        <p className="text-neutral-500">Analyze profit margins and performance</p>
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
          href="/reports/profit"
          className="inline-flex items-center justify-center h-10 px-4 py-2 rounded-md border border-neutral-200 bg-white text-sm font-medium hover:bg-neutral-100"
        >
          Reset
        </a>
      </form>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Total Revenue</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatCurrency(totalRevenue)}</div>
            <p className="text-xs text-neutral-500">{overallSummary._count} transactions</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Cost of Goods Sold</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-orange-600">{formatCurrency(totalCOGS)}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Total Profit</CardTitle>
          </CardHeader>
          <CardContent>
            <div className={`text-2xl font-bold ${totalProfit >= 0 ? "text-green-600" : "text-red-600"}`}>
              {formatCurrency(totalProfit)}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Profit Margin</CardTitle>
          </CardHeader>
          <CardContent>
            <div className={`text-2xl font-bold ${profitMargin >= 0 ? "text-green-600" : "text-red-600"}`}>
              {profitMargin.toFixed(1)}%
            </div>
            <p className="text-xs text-neutral-500">
              Discounts: {formatCurrency(totalDiscount)}
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Profit by Category</CardTitle>
          </CardHeader>
          <CardContent>
            {categoryProfits.length === 0 ? (
              <p className="text-neutral-500 text-sm">No profit data</p>
            ) : (
              <div className="space-y-4">
                {categoryProfits.map((cat) => {
                  const profit = Number(cat.totalProfit || 0);
                  const width = maxCategoryProfit > 0 ? (Math.abs(profit) / maxCategoryProfit) * 100 : 0;
                  return (
                    <div key={cat.categoryName}>
                      <div className="flex items-center justify-between text-sm mb-1">
                        <span className="font-medium">{cat.categoryName}</span>
                        <span className={`font-medium ${profit >= 0 ? "text-green-600" : "text-red-600"}`}>
                          {formatCurrency(profit)}
                        </span>
                      </div>
                      <div className="w-full bg-neutral-100 rounded-full h-3">
                        <div
                          className={`h-3 rounded-full transition-all ${profit >= 0 ? "bg-green-500" : "bg-red-500"}`}
                          style={{ width: `${width}%` }}
                        />
                      </div>
                      <div className="flex justify-between text-xs text-neutral-500 mt-1">
                        <span>Revenue: {formatCurrency(Number(cat.totalRevenue || 0))}</span>
                        <span>Qty: {Number(cat.totalQuantity)}</span>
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
            <CardTitle className="text-lg">Profit by Product</CardTitle>
          </CardHeader>
          <CardContent>
            {productProfits.length === 0 ? (
              <p className="text-neutral-500 text-sm">No profit data</p>
            ) : (
              <div className="overflow-x-auto max-h-96 overflow-y-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b">
                      <th className="text-left p-2 font-medium">Product</th>
                      <th className="text-left p-2 font-medium">Category</th>
                      <th className="text-right p-2 font-medium">Qty Sold</th>
                      <th className="text-right p-2 font-medium">Revenue</th>
                      <th className="text-right p-2 font-medium">Profit</th>
                    </tr>
                  </thead>
                  <tbody>
                    {productProfits.map((p) => {
                      const profit = Number(p.totalProfit || 0);
                      return (
                        <tr key={p.productName} className="border-b last:border-0 hover:bg-neutral-50">
                          <td className="p-2 font-medium">{p.productName}</td>
                          <td className="p-2 text-neutral-500">{p.categoryName}</td>
                          <td className="p-2 text-right">{Number(p.totalQuantity)}</td>
                          <td className="p-2 text-right">{formatCurrency(Number(p.totalRevenue || 0))}</td>
                          <td className={`p-2 text-right font-medium ${profit >= 0 ? "text-green-600" : "text-red-600"}`}>
                            {formatCurrency(profit)}
                          </td>
                        </tr>
                      );
                    })}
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
