import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatCurrency } from "@/lib/utils";

export default async function InventoryReportPage() {
  const session = await auth();

  if (!session) {
    redirect("/login");
  }

  const [products, categoryValues, lowStockProducts, outOfStockProducts] = await Promise.all([
    prisma.product.findMany({
      where: { isActive: true },
      include: {
        category: { select: { name: true } },
        supplier: { select: { name: true } },
      },
      orderBy: { name: "asc" },
    }),
    prisma.$queryRaw`
      SELECT c.name as "categoryName", COUNT(p.id) as "productCount",
        SUM(p."currentQuantity") as "totalQuantity",
        SUM(p."buyingPrice" * p."currentQuantity") as "stockValue"
      FROM products p
      JOIN categories c ON p."categoryId" = c.id
      WHERE p."isActive" = true
      GROUP BY c.name
      ORDER BY "stockValue" DESC
    ` as Promise<{ categoryName: string; productCount: bigint; totalQuantity: bigint; stockValue: bigint }[]>,
    prisma.product.findMany({
      where: {
        isActive: true,
        currentQuantity: { gt: 0 },
        minStockLevel: { gt: 0 },
      },
      include: { category: { select: { name: true } } },
      orderBy: { currentQuantity: "asc" },
    }),
    prisma.product.findMany({
      where: { isActive: true, currentQuantity: 0 },
      include: { category: { select: { name: true } } },
      orderBy: { name: "asc" },
    }),
  ]);

  const lowStockFiltered = lowStockProducts.filter(
    (p) => p.currentQuantity <= p.minStockLevel
  );

  const totalInventoryValue = products.reduce(
    (sum, p) => sum + Number(p.buyingPrice) * p.currentQuantity,
    0
  );
  const totalRetailValue = products.reduce(
    (sum, p) => sum + Number(p.sellingPrice) * p.currentQuantity,
    0
  );
  const totalUnits = products.reduce((sum, p) => sum + p.currentQuantity, 0);

  const maxCategoryValue =
    categoryValues.length > 0
      ? Math.max(...categoryValues.map((c) => Number(c.stockValue || 0)))
      : 1;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-neutral-900">Inventory Report</h2>
        <p className="text-neutral-500">Overview of stock levels and values</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Total Products</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{products.length}</div>
            <p className="text-xs text-neutral-500">{totalUnits} total units</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Stock Value (Cost)</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatCurrency(totalInventoryValue)}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Stock Value (Retail)</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatCurrency(totalRetailValue)}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Potential Profit</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-600">
              {formatCurrency(totalRetailValue - totalInventoryValue)}
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Stock Value by Category</CardTitle>
          </CardHeader>
          <CardContent>
            {categoryValues.length === 0 ? (
              <p className="text-neutral-500 text-sm">No data</p>
            ) : (
              <div className="space-y-3">
                {categoryValues.map((cat) => {
                  const val = Number(cat.stockValue || 0);
                  const width = maxCategoryValue > 0 ? (val / maxCategoryValue) * 100 : 0;
                  return (
                    <div key={cat.categoryName}>
                      <div className="flex items-center justify-between text-sm mb-1">
                        <span className="font-medium">{cat.categoryName}</span>
                        <span className="text-neutral-500">
                          {Number(cat.productCount)} products &middot; {formatCurrency(val)}
                        </span>
                      </div>
                      <div className="w-full bg-neutral-100 rounded-full h-3">
                        <div
                          className="bg-emerald-500 h-3 rounded-full transition-all"
                          style={{ width: `${width}%` }}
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
            <CardTitle className="text-lg">Low Stock Items ({lowStockFiltered.length})</CardTitle>
          </CardHeader>
          <CardContent>
            {lowStockFiltered.length === 0 ? (
              <p className="text-neutral-500 text-sm">No low stock items</p>
            ) : (
              <div className="overflow-x-auto max-h-64 overflow-y-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b">
                      <th className="text-left p-2 font-medium">Product</th>
                      <th className="text-left p-2 font-medium">Category</th>
                      <th className="text-right p-2 font-medium">Current</th>
                      <th className="text-right p-2 font-medium">Min</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lowStockFiltered.map((p) => (
                      <tr key={p.id} className="border-b last:border-0">
                        <td className="p-2 font-medium">{p.name}</td>
                        <td className="p-2 text-neutral-500">{p.category.name}</td>
                        <td className="p-2 text-right text-orange-600 font-medium">{p.currentQuantity}</td>
                        <td className="p-2 text-right">{p.minStockLevel}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Out of Stock Items ({outOfStockProducts.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {outOfStockProducts.length === 0 ? (
            <p className="text-neutral-500 text-sm">No out of stock items</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b">
                    <th className="text-left p-2 font-medium">Product</th>
                    <th className="text-left p-2 font-medium">SKU</th>
                    <th className="text-left p-2 font-medium">Barcode</th>
                    <th className="text-left p-2 font-medium">Category</th>
                    <th className="text-right p-2 font-medium">Buying Price</th>
                    <th className="text-right p-2 font-medium">Selling Price</th>
                  </tr>
                </thead>
                <tbody>
                  {outOfStockProducts.map((p) => (
                    <tr key={p.id} className="border-b last:border-0">
                      <td className="p-2 font-medium">{p.name}</td>
                      <td className="p-2 text-xs font-mono">{p.sku || "—"}</td>
                      <td className="p-2 text-xs font-mono">{p.barcode || "—"}</td>
                      <td className="p-2 text-neutral-500">{p.category.name}</td>
                      <td className="p-2 text-right">{formatCurrency(Number(p.buyingPrice))}</td>
                      <td className="p-2 text-right">{formatCurrency(Number(p.sellingPrice))}</td>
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
          <CardTitle className="text-lg">All Products ({products.length})</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b">
                  <th className="text-left p-2 font-medium">Product</th>
                  <th className="text-left p-2 font-medium">Category</th>
                  <th className="text-right p-2 font-medium">Qty</th>
                  <th className="text-right p-2 font-medium">Min</th>
                  <th className="text-right p-2 font-medium">Buy Price</th>
                  <th className="text-right p-2 font-medium">Sell Price</th>
                  <th className="text-right p-2 font-medium">Stock Value</th>
                  <th className="text-left p-2 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {products.map((p) => {
                  const stockVal = Number(p.buyingPrice) * p.currentQuantity;
                  const isOutOfStock = p.currentQuantity === 0;
                  const isLowStock =
                    p.currentQuantity > 0 &&
                    p.minStockLevel > 0 &&
                    p.currentQuantity <= p.minStockLevel;
                  return (
                    <tr key={p.id} className="border-b last:border-0 hover:bg-neutral-50">
                      <td className="p-2 font-medium">{p.name}</td>
                      <td className="p-2 text-neutral-500">{p.category.name}</td>
                      <td className="p-2 text-right">
                        <span
                          className={
                            isOutOfStock
                              ? "text-red-600 font-bold"
                              : isLowStock
                              ? "text-orange-600 font-medium"
                              : ""
                          }
                        >
                          {p.currentQuantity}
                        </span>
                      </td>
                      <td className="p-2 text-right">{p.minStockLevel}</td>
                      <td className="p-2 text-right">{formatCurrency(Number(p.buyingPrice))}</td>
                      <td className="p-2 text-right">{formatCurrency(Number(p.sellingPrice))}</td>
                      <td className="p-2 text-right font-medium">{formatCurrency(stockVal)}</td>
                      <td className="p-2">
                        <Badge
                          variant={
                            isOutOfStock
                              ? "destructive"
                              : isLowStock
                              ? "warning"
                              : "success"
                          }
                        >
                          {isOutOfStock ? "Out of Stock" : isLowStock ? "Low Stock" : "OK"}
                        </Badge>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
