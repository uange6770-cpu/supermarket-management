import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const session = await auth();

  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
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
      lowStockCount,
      outOfStockCount,
      inventoryProducts,
      recentSales,
      recentPurchases,
      lowStockProducts,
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
      prisma.$queryRaw`
        SELECT COUNT(*) as count FROM products
        WHERE "isActive" = true AND "currentQuantity" > 0 AND "currentQuantity" <= "minStockLevel"
      ` as Promise<{ count: bigint }[]>,
      prisma.product.count({
        where: { isActive: true, currentQuantity: 0 },
      }),
      prisma.product.findMany({
        where: { isActive: true },
        select: {
          id: true,
          name: true,
          currentQuantity: true,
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
          currentQuantity: { gt: 0 },
        },
        include: { category: { select: { name: true } } },
        orderBy: { currentQuantity: "asc" },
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

    let totalInventoryValue = 0;
    let estimatedProfit = 0;
    for (const p of inventoryProducts) {
      const buyPrice = Number(p.buyingPrice);
      const sellPrice = Number(p.sellingPrice);
      totalInventoryValue += buyPrice * p.currentQuantity;
      estimatedProfit += (sellPrice - buyPrice) * p.currentQuantity;
    }

    const lowStockFiltered = lowStockProducts.filter(
      (p) => p.currentQuantity <= (p as unknown as { minStockLevel: number }).minStockLevel
    );

    return NextResponse.json({
      todaySales: Number(todaySalesResult._sum.total || 0),
      todayTransactions,
      totalProducts,
      lowStockCount: Number(lowStockCount[0]?.count || 0),
      outOfStockCount,
      totalInventoryValue,
      estimatedProfit,
      recentSales,
      recentPurchases,
      lowStockProducts: lowStockFiltered,
      expiringSoonProducts,
      salesByCategory,
      topSellingProducts,
    });
  } catch (error) {
    console.error("Error fetching dashboard data:", error);
    return NextResponse.json(
      { error: "Failed to fetch dashboard data" },
      { status: 500 }
    );
  }
}
