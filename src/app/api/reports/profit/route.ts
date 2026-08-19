import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET(request: Request) {
  const session = await auth();

  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const dateFrom = searchParams.get("dateFrom");
    const dateTo = searchParams.get("dateTo");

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

    const hasDateFilter = Object.keys(dateFilter).length > 0;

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
        ${hasDateFilter ? prisma.$queryRaw`JOIN sales s ON si."saleId" = s.id WHERE s."createdAt" >= ${dateFilter.gte || new Date(0)} AND s."createdAt" <= ${dateFilter.lte || new Date()}` : prisma.$queryRaw``}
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
        ${hasDateFilter ? prisma.$queryRaw`JOIN sales s ON si."saleId" = s.id WHERE s."createdAt" >= ${dateFilter.gte || new Date(0)} AND s."createdAt" <= ${dateFilter.lte || new Date()}` : prisma.$queryRaw``}
        GROUP BY c.name
        ORDER BY "totalProfit" DESC
      ` as Promise<{ categoryName: string; totalQuantity: bigint; totalRevenue: bigint; totalCost: bigint; totalProfit: bigint }[]>,
      prisma.sale.aggregate({
        where: hasDateFilter ? { createdAt: dateFilter } : undefined,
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

    return NextResponse.json({
      productProfits,
      categoryProfits,
      summary: {
        totalRevenue,
        totalDiscount,
        totalTax,
        totalCOGS,
        totalProfit,
        profitMargin,
        totalTransactions: overallSummary._count,
      },
    });
  } catch (error) {
    console.error("Error fetching profit report:", error);
    return NextResponse.json(
      { error: "Failed to fetch profit report" },
      { status: 500 }
    );
  }
}
