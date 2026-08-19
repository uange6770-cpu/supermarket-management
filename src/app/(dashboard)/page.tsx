import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatCurrency, formatDate } from "@/lib/utils";
import Link from "next/link";

export default async function HomePage() {
  const session = await auth();

  if (!session) {
    redirect("/login");
  }

  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  const todayEnd = new Date();
  todayEnd.setHours(23, 59, 59, 999);

  const now = new Date();
  const thirtyDaysFromNow = new Date();
  thirtyDaysFromNow.setDate(now.getDate() + 30);

  const [
    todaySalesResult,
    todayTransactions,
    totalProducts,
    lowStockProducts,
    outOfStockCount,
    inventoryValueResult,
    profitResult,
    recentSales,
    recentPurchases,
    expiringSoonProducts,
    salesByCategory,
    topSellingProducts,
  ] = await Promise.all([
    prisma.sale.aggregate({
      where: { createdAt: { gte: todayStart, lte: todayEnd } },
      _sum: { total: true },
    }),
    prisma.sale.count({
      where: { createdAt: { gte: todayStart, lte: todayEnd } },
    }),
    prisma.product.count({ where: { isActive: true } }),
    prisma.product.findMany({
      where: {
        isActive: true,
        currentQuantity: { gt: 0 },
        OR: [
          { minStockLevel: { gt: 0 } },
        ],
      },
      include: { category: { select: { name: true } } },
      orderBy: { currentQuantity: "asc" },
    }),
    prisma.product.count({
      where: { isActive: true, currentQuantity: 0 },
    }),
    prisma.product.aggregate({
      where: { isActive: true },
      _sum: {
        buyingPrice: true,
      },
    }),
    prisma.product.aggregate({
      where: { isActive: true },
      _sum: {
        buyingPrice: true,
        sellingPrice: true,
      },
    }),
    prisma.sale.findMany({
      take: 10,
      orderBy: { createdAt: "desc" },
      include: {
        user: { select: { name: true } },
        items: {
          include: { product: { select: { name: true } } },
        },
      },
    }),
    prisma.purchase.findMany({
      take: 5,
      orderBy: { createdAt: "desc" },
      include: {
        supplier: { select: { name: true } },
      },
    }),
    prisma.product.findMany({
      where: {
        isActive: true,
        expiryDate: { not: null, gte: now, lte: thirtyDaysFromNow },
      },
      include: { category: { select: { name: true } } },
      orderBy: { expiryDate: "asc" },
    }),
    prisma.$queryRaw`
      SELECT c.name as "categoryName", SUM(si.quantity) as "totalQuantity"
      FROM sale_items si
      JOIN products p ON si."productId" = p.id
      JOIN categories c ON p."categoryId" = c.id
      GROUP BY c.name
      ORDER BY "totalQuantity" DESC
    ` as Promise<{ categoryName: string; totalQuantity: bigint }[]>,
    prisma.$queryRaw`
      SELECT p.name as "productName", SUM(si.quantity) as "totalQuantity", SUM(si.total) as "totalRevenue"
      FROM sale_items si
      JOIN products p ON si."productId" = p.id
      GROUP BY p.name
      ORDER BY "totalQuantity" DESC
      LIMIT 5
    ` as Promise<{ productName: string; totalQuantity: bigint; totalRevenue: bigint }[]>,
  ]);

  const lowStockFiltered = lowStockProducts.filter(
    (p) => p.currentQuantity <= p.minStockLevel
  );

  const todaySalesAmount = Number(todaySalesResult._sum.total || 0);
  const totalInventoryValue = inventoryValueResult._sum.buyingPrice
    ? Number(inventoryValueResult._sum.buyingPrice)
    : 0;

  const totalBuyingSum = profitResult._sum.buyingPrice
    ? Number(profitResult._sum.buyingPrice)
    : 0;
  const totalSellingSum = profitResult._sum.sellingPrice
    ? Number(profitResult._sum.sellingPrice)
    : 0;

  let totalInventoryQuantity = 0;
  const inventoryProducts = await prisma.product.findMany({
    where: { isActive: true },
    select: { currentQuantity: true, buyingPrice: true },
  });
  for (const p of inventoryProducts) {
    totalInventoryQuantity += p.currentQuantity;
  }

  const estimatedProfit = totalSellingSum - totalBuyingSum;

  const maxCategoryQty =
    salesByCategory.length > 0
      ? Math.max(...salesByCategory.map((c) => Number(c.totalQuantity)))
      : 1;

  const maxTopQty =
    topSellingProducts.length > 0
      ? Math.max(...topSellingProducts.map((p) => Number(p.totalQuantity)))
      : 1;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-neutral-900">Dashboard</h2>
        <p className="text-neutral-500">Welcome back, {session.user?.name}</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Today&apos;s Sales</CardTitle>
            <span className="text-2xl">&#x1F4B0;</span>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatCurrency(todaySalesAmount)}</div>
            <p className="text-xs text-neutral-500">{todayTransactions} transactions</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Total Products</CardTitle>
            <span className="text-2xl">&#x1F4E6;</span>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalProducts}</div>
            <p className="text-xs text-neutral-500">Active products</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Low Stock</CardTitle>
            <span className="text-2xl">&#x26A0;&#xFE0F;</span>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-orange-600">{lowStockFiltered.length}</div>
            <p className="text-xs text-neutral-500">Products below minimum</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Out of Stock</CardTitle>
            <span className="text-2xl">&#x1F6AB;</span>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-red-600">{outOfStockCount}</div>
            <p className="text-xs text-neutral-500">Products with zero qty</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Inventory Value</CardTitle>
            <span className="text-2xl">&#x1F4CA;</span>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatCurrency(totalInventoryValue)}</div>
            <p className="text-xs text-neutral-500">{totalInventoryQuantity} units total</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Estimated Profit</CardTitle>
            <span className="text-2xl">&#x1F4B8;</span>
          </CardHeader>
          <CardContent>
            <div className={`text-2xl font-bold ${estimatedProfit >= 0 ? "text-green-600" : "text-red-600"}`}>
              {formatCurrency(estimatedProfit)}
            </div>
            <p className="text-xs text-neutral-500">Based on current inventory</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Low Stock Alerts</CardTitle>
          </CardHeader>
          <CardContent>
            {lowStockFiltered.length === 0 ? (
              <p className="text-neutral-500 text-sm">No low stock items</p>
            ) : (
              <div className="space-y-3">
                {lowStockFiltered.slice(0, 8).map((product) => (
                  <div
                    key={product.id}
                    className="flex items-center justify-between p-3 bg-orange-50 rounded-lg"
                  >
                    <div>
                      <p className="font-medium text-sm">{product.name}</p>
                      <p className="text-xs text-neutral-500">{product.category.name}</p>
                    </div>
                    <div className="text-right">
                      <Badge variant="warning">
                        {product.currentQuantity} / {product.minStockLevel}
                      </Badge>
                      <p className="text-xs text-neutral-400 mt-1">current / min</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Expiring Soon (30 days)</CardTitle>
          </CardHeader>
          <CardContent>
            {expiringSoonProducts.length === 0 ? (
              <p className="text-neutral-500 text-sm">No products expiring soon</p>
            ) : (
              <div className="space-y-3">
                {expiringSoonProducts.map((product) => (
                  <div
                    key={product.id}
                    className="flex items-center justify-between p-3 bg-red-50 rounded-lg"
                  >
                    <div>
                      <p className="font-medium text-sm">{product.name}</p>
                      <p className="text-xs text-neutral-500">{product.category.name}</p>
                    </div>
                    <div className="text-right">
                      <Badge variant="destructive">
                        {formatDate(product.expiryDate!)}
                      </Badge>
                      <p className="text-xs text-neutral-400 mt-1">Qty: {product.currentQuantity}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Sales by Category</CardTitle>
          </CardHeader>
          <CardContent>
            {salesByCategory.length === 0 ? (
              <p className="text-neutral-500 text-sm">No sales data yet</p>
            ) : (
              <div className="space-y-3">
                {salesByCategory.map((cat) => {
                  const qty = Number(cat.totalQuantity);
                  const width = maxCategoryQty > 0 ? (qty / maxCategoryQty) * 100 : 0;
                  return (
                    <div key={cat.categoryName}>
                      <div className="flex items-center justify-between text-sm mb-1">
                        <span className="font-medium">{cat.categoryName}</span>
                        <span className="text-neutral-500">{qty} units</span>
                      </div>
                      <div className="w-full bg-neutral-100 rounded-full h-3">
                        <div
                          className="bg-blue-500 h-3 rounded-full transition-all"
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
            <CardTitle className="text-lg">Top 5 Selling Products</CardTitle>
          </CardHeader>
          <CardContent>
            {topSellingProducts.length === 0 ? (
              <p className="text-neutral-500 text-sm">No sales data yet</p>
            ) : (
              <div className="space-y-3">
                {topSellingProducts.map((prod) => {
                  const qty = Number(prod.totalQuantity);
                  const rev = Number(prod.totalRevenue);
                  const width = maxTopQty > 0 ? (qty / maxTopQty) * 100 : 0;
                  return (
                    <div key={prod.productName}>
                      <div className="flex items-center justify-between text-sm mb-1">
                        <span className="font-medium truncate mr-2">{prod.productName}</span>
                        <span className="text-neutral-500 whitespace-nowrap">{qty} sold &middot; {formatCurrency(rev)}</span>
                      </div>
                      <div className="w-full bg-neutral-100 rounded-full h-3">
                        <div
                          className="bg-green-500 h-3 rounded-full transition-all"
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
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="text-lg">Recent Sales</CardTitle>
              <Link href="/reports/sales" className="text-sm text-blue-600 hover:underline">
                View All
              </Link>
            </div>
          </CardHeader>
          <CardContent>
            {recentSales.length === 0 ? (
              <p className="text-neutral-500 text-sm">No sales yet</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b">
                      <th className="text-left p-2 font-medium">Date</th>
                      <th className="text-left p-2 font-medium">Total</th>
                      <th className="text-left p-2 font-medium">Payment</th>
                      <th className="text-left p-2 font-medium">Cashier</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentSales.map((sale) => (
                      <tr key={sale.id} className="border-b last:border-0">
                        <td className="p-2 text-xs">{formatDate(sale.createdAt)}</td>
                        <td className="p-2 font-medium">{formatCurrency(Number(sale.total))}</td>
                        <td className="p-2">
                          <Badge variant="secondary">{sale.paymentMethod}</Badge>
                        </td>
                        <td className="p-2 text-neutral-500">{sale.user.name}</td>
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
            <div className="flex items-center justify-between">
              <CardTitle className="text-lg">Recent Purchases</CardTitle>
              <Link href="/purchases" className="text-sm text-blue-600 hover:underline">
                View All
              </Link>
            </div>
          </CardHeader>
          <CardContent>
            {recentPurchases.length === 0 ? (
              <p className="text-neutral-500 text-sm">No purchases yet</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b">
                      <th className="text-left p-2 font-medium">Date</th>
                      <th className="text-left p-2 font-medium">Supplier</th>
                      <th className="text-left p-2 font-medium">Invoice</th>
                      <th className="text-left p-2 font-medium">Total</th>
                      <th className="text-left p-2 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentPurchases.map((purchase) => (
                      <tr key={purchase.id} className="border-b last:border-0">
                        <td className="p-2 text-xs">{formatDate(purchase.createdAt)}</td>
                        <td className="p-2 text-neutral-500">{purchase.supplier.name}</td>
                        <td className="p-2 text-xs font-mono">{purchase.invoiceNo || "—"}</td>
                        <td className="p-2 font-medium">{formatCurrency(Number(purchase.totalCost))}</td>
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
