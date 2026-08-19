import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatDate } from "@/lib/utils";

const movementTypeColors: Record<string, string> = {
  PURCHASE: "success",
  SALE: "default",
  DAMAGED: "destructive",
  EXPIRED: "destructive",
  RETURNED: "warning",
  MANUAL_ADJUSTMENT: "secondary",
  STOCK_TRANSFER: "secondary",
};

export default async function StockMovementsPage({
  searchParams,
}: {
  searchParams: Promise<{
    dateFrom?: string;
    dateTo?: string;
    type?: string;
    productId?: string;
  }>;
}) {
  const session = await auth();

  if (!session) {
    redirect("/login");
  }

  const { dateFrom, dateTo, type, productId } = await searchParams;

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

  const where: Record<string, unknown> = {};
  if (Object.keys(dateFilter).length > 0) {
    where.createdAt = dateFilter;
  }
  if (type) {
    where.type = type;
  }
  if (productId) {
    where.productId = productId;
  }

  const [movements, products, typeBreakdown] = await Promise.all([
    prisma.stockMovement.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: {
        product: { select: { name: true, sku: true } },
        user: { select: { name: true } },
      },
    }),
    prisma.product.findMany({
      where: { isActive: true },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    prisma.$queryRaw`
      SELECT type, COUNT(*) as count, SUM(quantity) as "totalQuantity"
      FROM stock_movements
      ${Object.keys(dateFilter).length > 0 ? prisma.$queryRaw`WHERE "createdAt" >= ${dateFilter.gte || new Date(0)} AND "createdAt" <= ${dateFilter.lte || new Date()}` : prisma.$queryRaw``}
      GROUP BY type
      ORDER BY "totalQuantity" DESC
    ` as Promise<{ type: string; count: bigint; totalQuantity: bigint }[]>,
  ]);

  const typeLabels: Record<string, string> = {
    PURCHASE: "Purchase",
    SALE: "Sale",
    DAMAGED: "Damaged",
    EXPIRED: "Expired",
    RETURNED: "Returned",
    MANUAL_ADJUSTMENT: "Manual Adjustment",
    STOCK_TRANSFER: "Stock Transfer",
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-neutral-900">Stock Movements</h2>
        <p className="text-neutral-500">Track all inventory changes</p>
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
        <div>
          <label className="block text-sm font-medium text-neutral-700 mb-1">Type</label>
          <select
            name="type"
            defaultValue={type || ""}
            className="flex h-10 rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm"
          >
            <option value="">All Types</option>
            {Object.entries(typeLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-neutral-700 mb-1">Product</label>
          <select
            name="productId"
            defaultValue={productId || ""}
            className="flex h-10 rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm"
          >
            <option value="">All Products</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
        <button
          type="submit"
          className="inline-flex items-center justify-center h-10 px-4 py-2 rounded-md bg-neutral-900 text-neutral-50 text-sm font-medium hover:bg-neutral-900/90"
        >
          Filter
        </button>
        <a
          href="/reports/stock-movements"
          className="inline-flex items-center justify-center h-10 px-4 py-2 rounded-md border border-neutral-200 bg-white text-sm font-medium hover:bg-neutral-100"
        >
          Reset
        </a>
      </form>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {typeBreakdown.map((tb) => (
          <Card key={tb.type}>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium">
                {typeLabels[tb.type] || tb.type}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{Number(tb.totalQuantity)}</div>
              <p className="text-xs text-neutral-500">{Number(tb.count)} movements</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">All Movements ({movements.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {movements.length === 0 ? (
            <p className="text-neutral-500 text-sm">No stock movements found</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b">
                    <th className="text-left p-2 font-medium">Date</th>
                    <th className="text-left p-2 font-medium">Product</th>
                    <th className="text-left p-2 font-medium">Type</th>
                    <th className="text-right p-2 font-medium">Quantity</th>
                    <th className="text-left p-2 font-medium">Reference</th>
                    <th className="text-left p-2 font-medium">Created By</th>
                    <th className="text-left p-2 font-medium">Notes</th>
                  </tr>
                </thead>
                <tbody>
                  {movements.map((m) => (
                    <tr key={m.id} className="border-b last:border-0 hover:bg-neutral-50">
                      <td className="p-2 text-xs whitespace-nowrap">{formatDate(m.createdAt)}</td>
                      <td className="p-2 font-medium">
                        <div>{m.product.name}</div>
                        {m.product.sku && (
                          <div className="text-xs text-neutral-400 font-mono">{m.product.sku}</div>
                        )}
                      </td>
                      <td className="p-2">
                        <Badge variant={movementTypeColors[m.type] as "default" | "secondary" | "destructive" | "success" | "warning" || "secondary"}>
                          {typeLabels[m.type] || m.type}
                        </Badge>
                      </td>
                      <td className="p-2 text-right font-medium">
                        <span
                          className={
                            m.type === "SALE" || m.type === "DAMAGED" || m.type === "EXPIRED"
                              ? "text-red-600"
                              : "text-green-600"
                          }
                        >
                          {m.type === "SALE" || m.type === "DAMAGED" || m.type === "EXPIRED"
                            ? `-${m.quantity}`
                            : `+${m.quantity}`}
                        </span>
                      </td>
                      <td className="p-2 text-xs text-neutral-500">
                        {m.referenceType && (
                          <span className="font-mono">{m.referenceType}: {m.referenceId?.slice(0, 8)}...</span>
                        )}
                        {!m.referenceType && "—"}
                      </td>
                      <td className="p-2 text-neutral-500">{m.user?.name || "—"}</td>
                      <td className="p-2 text-xs text-neutral-500 max-w-[200px] truncate">
                        {m.notes || "—"}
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
