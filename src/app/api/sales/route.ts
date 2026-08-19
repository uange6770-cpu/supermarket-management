import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET(request: Request) {
  const session = await auth();

  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const dateFrom = searchParams.get("dateFrom");
  const dateTo = searchParams.get("dateTo");
  const userId = searchParams.get("userId");

  const where: Record<string, unknown> = {};

  if (session.user?.role === "CASHIER") {
    where.userId = (session.user as { id: string }).id;
  } else if (userId) {
    where.userId = userId;
  }

  if (dateFrom || dateTo) {
    where.createdAt = {};
    if (dateFrom) {
      (where.createdAt as Record<string, Date>).gte = new Date(dateFrom);
    }
    if (dateTo) {
      const to = new Date(dateTo);
      to.setHours(23, 59, 59, 999);
      (where.createdAt as Record<string, Date>).lte = to;
    }
  }

  const sales = await prisma.sale.findMany({
    where,
    include: {
      user: { select: { id: true, name: true } },
      items: {
        include: {
          product: { select: { id: true, name: true } },
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json(sales);
}

export async function POST(request: Request) {
  const session = await auth();

  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { items, discount = 0, paymentMethod = "CASH", notes } = body;

    if (!items || !Array.isArray(items) || items.length === 0) {
      return NextResponse.json(
        { error: "Sale must contain at least one item" },
        { status: 400 }
      );
    }

    const productIds = items.map((item: { productId: string }) => item.productId);
    const products = await prisma.product.findMany({
      where: { id: { in: productIds } },
    });

    if (products.length !== productIds.length) {
      return NextResponse.json(
        { error: "One or more products not found" },
        { status: 400 }
      );
    }

    interface ProductRecord {
      id: string;
      name: string;
      sellingPrice: { toString(): string };
      currentQuantity: number;
    }

    const productMap = new Map<string, ProductRecord>(
      products.map((p: ProductRecord) => [p.id, p])
    );

    for (const item of items) {
      const product = productMap.get(item.productId);
      if (!product) {
        return NextResponse.json(
          { error: `Product ${item.productId} not found` },
          { status: 400 }
        );
      }
      if (product.currentQuantity < item.quantity) {
        return NextResponse.json(
          {
            error: `Insufficient stock for "${product.name}". Available: ${product.currentQuantity}, requested: ${item.quantity}`,
          },
          { status: 400 }
        );
      }
    }

    let subtotal = 0;
    const lineItems: {
      productId: string;
      quantity: number;
      unitPrice: number;
      total: number;
    }[] = [];

    for (const item of items) {
      const product = productMap.get(item.productId)!;
      const unitPrice = Number(product.sellingPrice.toString());
      const lineTotal = unitPrice * item.quantity;
      subtotal += lineTotal;
      lineItems.push({
        productId: item.productId,
        quantity: item.quantity,
        unitPrice,
        total: lineTotal,
      });
    }

    const discountAmount = Number(discount) || 0;
    const afterDiscount = subtotal - discountAmount;
    const taxRate = 0.15;
    const tax = afterDiscount * taxRate;
    const total = afterDiscount + tax;

    const sale = await prisma.$transaction(async (tx) => {
      const createdSale = await tx.sale.create({
        data: {
          subtotal,
          discount: discountAmount,
          tax,
          total,
          paymentMethod,
          paymentStatus: "PAID",
          notes: notes || null,
          userId: (session.user as { id: string }).id,
        },
      });

      for (const lineItem of lineItems) {
        await tx.saleItem.create({
          data: {
            quantity: lineItem.quantity,
            unitPrice: lineItem.unitPrice,
            total: lineItem.total,
            saleId: createdSale.id,
            productId: lineItem.productId,
          },
        });

        await tx.product.update({
          where: { id: lineItem.productId },
          data: {
            currentQuantity: { decrement: lineItem.quantity },
          },
        });

        await tx.stockMovement.create({
          data: {
            type: "SALE",
            quantity: lineItem.quantity,
            referenceType: "Sale",
            referenceId: createdSale.id,
            notes: `Sale #${createdSale.id.slice(-8).toUpperCase()}`,
            productId: lineItem.productId,
            createdBy: (session.user as { id: string }).id,
          },
        });
      }

      return createdSale;
    });

    const fullSale = await prisma.sale.findUnique({
      where: { id: (sale as { id: string }).id },
      include: {
        user: { select: { id: true, name: true } },
        items: {
          include: {
            product: { select: { id: true, name: true, barcode: true } },
          },
        },
      },
    });

    return NextResponse.json(fullSale, { status: 201 });
  } catch (error) {
    console.error("Error creating sale:", error);
    return NextResponse.json(
      { error: "Failed to create sale" },
      { status: 500 }
    );
  }
}
