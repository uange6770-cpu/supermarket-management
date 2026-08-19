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

    return NextResponse.json({
      sales,
      summary: {
        totalSales: Number(summary._sum.total || 0),
        totalTransactions: summary._count,
        avgTransaction: Number(summary._avg.total || 0),
        totalDiscount: Number(summary._sum.discount || 0),
        totalTax: Number(summary._sum.tax || 0),
      },
      paymentBreakdown,
      dailySales,
    });
  } catch (error) {
    console.error("Error fetching sales report:", error);
    return NextResponse.json(
      { error: "Failed to fetch sales report" },
      { status: 500 }
    );
  }
}
