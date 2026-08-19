import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const ALLOWED_TYPES = [
  "DAMAGED",
  "EXPIRED",
  "RETURNED",
  "MANUAL_ADJUSTMENT",
  "STOCK_TRANSFER",
] as const;

export async function POST(request: Request) {
  const session = await auth();

  if (
    !session ||
    (session.user?.role !== "ADMIN" && session.user?.role !== "MANAGER")
  ) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { productId, type, quantity, notes } = body;

    if (!productId || !type || quantity === undefined || quantity === null) {
      return NextResponse.json(
        { error: "Product, type, and quantity are required" },
        { status: 400 }
      );
    }

    if (!ALLOWED_TYPES.includes(type)) {
      return NextResponse.json(
        { error: "Invalid adjustment type" },
        { status: 400 }
      );
    }

    const qty = parseInt(String(quantity), 10);
    if (isNaN(qty) || qty === 0) {
      return NextResponse.json(
        { error: "Quantity must be a non-zero integer" },
        { status: 400 }
      );
    }

    const product = await prisma.product.findUnique({
      where: { id: productId },
    });

    if (!product) {
      return NextResponse.json(
        { error: "Product not found" },
        { status: 404 }
      );
    }

    const newQuantity = product.currentQuantity + qty;

    if (newQuantity < 0) {
      return NextResponse.json(
        {
          error: `Insufficient stock. Current: ${product.currentQuantity}, adjustment: ${qty}`,
        },
        { status: 400 }
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      const movement = await tx.stockMovement.create({
        data: {
          type,
          quantity: Math.abs(qty),
          notes: notes || null,
          productId,
          createdBy: (session.user as { id: string }).id || null,
        },
      });

      const updatedProduct = await tx.product.update({
        where: { id: productId },
        data: { currentQuantity: newQuantity },
      });

      return { movement, product: updatedProduct };
    });

    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    console.error("Error adjusting stock:", error);
    return NextResponse.json(
      { error: "Failed to adjust stock" },
      { status: 500 }
    );
  }
}
