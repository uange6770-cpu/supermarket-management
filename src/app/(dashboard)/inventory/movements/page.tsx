import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { formatDate } from "@/lib/utils";

const TYPE_LABELS: Record<string, string> = {
  PURCHASE: "Purchase",
  SALE: "Sale",
  DAMAGED: "Damaged",
  EXPIRED: "Expired",
  RETURNED: "Returned",
  MANUAL_ADJUSTMENT: "Adjustment",
  STOCK_TRANSFER: "Transfer",
};

const TYPE_VARIANTS: Record<string, "success" | "destructive" | "warning" | "secondary" | "outline"> = {
  PURCHASE: "success",
  SALE: "destructive",
  DAMAGED: "warning",
  EXPIRED: "warning",
  RETURNED: "success",
  MANUAL_ADJUSTMENT: "secondary",
  STOCK_TRANSFER: "outline",
};

export default async function MovementsPage({
  searchParams,
}: {
  searchParams: Promise<{
    productId?: string;
    type?: string;
    dateFrom?: string;
    dateTo?: string;
    page?: string;
  }>;
}) {
  const session = await auth();

  if (!session) {
    redirect("/login");
  }

  const { productId, type, dateFrom, dateTo, page } = await searchParams;
  const currentPage = Math.max(1, parseInt(page || "1", 10));
  const perPage = 20;

  const where: Record<string, unknown> = {};

  if (productId) {
    where.productId = productId;
  }

  if (type) {
    where.type = type;
  }

  if (dateFrom || dateTo) {
    where.createdAt = {};
    if (dateFrom) {
      (where.createdAt as Record<string, unknown>).gte = new Date(dateFrom);
    }
    if (dateTo) {
      const toDate = new Date(dateTo);
      toDate.setHours(23, 59, 59, 999);
      (where.createdAt as Record<string, unknown>).lte = toDate;
    }
  }

  const [movements, total, products] = await Promise.all([
    prisma.stockMovement.findMany({
      where,
      include: {
        product: { select: { id: true, name: true } },
        user: { select: { name: true } },
      },
      orderBy: { createdAt: "desc" },
      skip: (currentPage - 1) * perPage,
      take: perPage,
    }),
    prisma.stockMovement.count({ where }),
    prisma.product.findMany({
      where: { isActive: true },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / perPage));

  function buildUrl(params: Record<string, string>) {
    const sp = new URLSearchParams();
    if (params.productId) sp.set("productId", params.productId);
    if (params.type) sp.set("type", params.type);
    if (params.dateFrom) sp.set("dateFrom", params.dateFrom);
    if (params.dateTo) sp.set("dateTo", params.dateTo);
    if (params.page) sp.set("page", params.page);
    return `/inventory/movements?${sp.toString()}`;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-neutral-900">Stock Movements</h2>
          <p className="text-neutral-500">History of all stock changes</p>
        </div>
        <a href="/inventory/movements" className="text-sm text-neutral-500 hover:text-neutral-700">
          Reset Filters
        </a>
      </div>

      <Card>
        <CardContent className="pt-6">
          <form className="flex flex-wrap gap-3 items-end" action="/inventory/movements">
            <div className="space-y-1">
              <label className="text-xs font-medium text-neutral-500">Product</label>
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
            <div className="space-y-1">
              <label className="text-xs font-medium text-neutral-500">Type</label>
              <select
                name="type"
                defaultValue={type || ""}
                className="flex h-10 rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm"
              >
                <option value="">All Types</option>
                {Object.entries(TYPE_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-neutral-500">From</label>
              <input
                type="date"
                name="dateFrom"
                defaultValue={dateFrom || ""}
                className="flex h-10 rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-neutral-500">To</label>
              <input
                type="date"
                name="dateTo"
                defaultValue={dateTo || ""}
                className="flex h-10 rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm"
              />
            </div>
            <Button type="submit" variant="outline" size="sm">
              Filter
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Movements ({total})</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b">
                  <th className="text-left p-3 font-medium">Date</th>
                  <th className="text-left p-3 font-medium">Product</th>
                  <th className="text-left p-3 font-medium">Type</th>
                  <th className="text-left p-3 font-medium">Quantity</th>
                  <th className="text-left p-3 font-medium">Reference</th>
                  <th className="text-left p-3 font-medium">Notes</th>
                  <th className="text-left p-3 font-medium">By</th>
                </tr>
              </thead>
              <tbody>
                {movements.map((movement) => {
                  const isNegative = ["SALE", "DAMAGED", "EXPIRED", "STOCK_TRANSFER"].includes(
                    movement.type
                  );
                  return (
                    <tr key={movement.id} className="border-b hover:bg-neutral-50">
                      <td className="p-3 text-neutral-500 whitespace-nowrap">
                        {formatDate(movement.createdAt)}
                      </td>
                      <td className="p-3 font-medium">{movement.product.name}</td>
                      <td className="p-3">
                        <Badge variant={TYPE_VARIANTS[movement.type] || "secondary"}>
                          {TYPE_LABELS[movement.type] || movement.type}
                        </Badge>
                      </td>
                      <td className="p-3">
                        <span
                          className={`font-medium ${
                            isNegative ? "text-red-600" : "text-green-600"
                          }`}
                        >
                          {isNegative ? "-" : "+"}
                          {movement.quantity}
                        </span>
                      </td>
                      <td className="p-3 text-neutral-500 text-xs">
                        {movement.referenceType && (
                          <span>
                            {movement.referenceType}
                            {movement.referenceId && ` #${movement.referenceId.slice(0, 8)}`}
                          </span>
                        )}
                        {!movement.referenceType && "—"}
                      </td>
                      <td className="p-3 text-neutral-500 max-w-[200px] truncate">
                        {movement.notes || "—"}
                      </td>
                      <td className="p-3 text-neutral-500">
                        {movement.user?.name || "System"}
                      </td>
                    </tr>
                  );
                })}
                {movements.length === 0 && (
                  <tr>
                    <td colSpan={7} className="p-3 text-center text-neutral-500">
                      No movements found
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between mt-4 pt-4 border-t">
              <p className="text-sm text-neutral-500">
                Page {currentPage} of {totalPages}
              </p>
              <div className="flex gap-2">
                {currentPage > 1 && (
                  <Button variant="outline" size="sm" asChild>
                    <a
                      href={buildUrl({
                        productId: productId || "",
                        type: type || "",
                        dateFrom: dateFrom || "",
                        dateTo: dateTo || "",
                        page: String(currentPage - 1),
                      })}
                    >
                      Previous
                    </a>
                  </Button>
                )}
                {currentPage < totalPages && (
                  <Button variant="outline" size="sm" asChild>
                    <a
                      href={buildUrl({
                        productId: productId || "",
                        type: type || "",
                        dateFrom: dateFrom || "",
                        dateTo: dateTo || "",
                        page: String(currentPage + 1),
                      })}
                    >
                      Next
                    </a>
                  </Button>
                )}
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
