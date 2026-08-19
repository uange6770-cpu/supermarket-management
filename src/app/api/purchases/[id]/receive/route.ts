import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth();

  if (!session || (session.user?.role !== "ADMIN" && session.user?.role !== "MANAGER")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { id } = await params;

    const purchase = await prisma.purchase.findUnique({
      where: { id },
      include: {
        items: true,
      },
    });

    if (!purchase) {
      return NextResponse.json({ error: "Purchase not found" }, { status: 404 });
    }

    if (purchase.status !== "ORDERED") {
      return NextResponse.json(
        { error: "Only ORDERED purchases can be received" },
        { status: 400 }
      );
    }

    const updatedPurchase = await prisma.$transaction(async (tx) => {
      for (const item of purchase.items) {
        await tx.product.update({
          where: { id: item.productId },
          data: {
            currentQuantity: {
              increment: item.quantity,
            },
          },
        });

        await tx.stockMovement.create({
          data: {
            type: "PURCHASE",
            quantity: item.quantity,
            referenceType: "Purchase",
            referenceId: purchase.id,
            notes: `Received from purchase ${purchase.invoiceNo}`,
            productId: item.productId,
            createdBy: (session.user as { id: string }).id,
          },
        });
      }

      return tx.purchase.update({
        where: { id },
        data: { status: "RECEIVED" },
        include: {
          supplier: { select: { id: true, name: true } },
          items: {
            include: { product: { select: { id: true, name: true, sku: true } } },
          },
        },
      });
    });

    return NextResponse.json(updatedPurchase);
  } catch (error) {
    console.error("Error receiving purchase:", error);
    return NextResponse.json({ error: "Failed to receive stock" }, { status: 500 });
  }
}
