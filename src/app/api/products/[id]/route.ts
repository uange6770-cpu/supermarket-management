import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth();

  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { id } = await params;

    const product = await prisma.product.findUnique({
      where: { id },
      include: {
        category: { select: { id: true, name: true } },
        supplier: { select: { id: true, name: true } },
      },
    });

    if (!product) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    return NextResponse.json(product);
  } catch (error) {
    console.error("Error fetching product:", error);
    return NextResponse.json({ error: "Failed to fetch product" }, { status: 500 });
  }
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth();

  if (!session || (session.user?.role !== "ADMIN" && session.user?.role !== "MANAGER")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { id } = await params;
    const body = await request.json();
    const {
      barcode,
      sku,
      name,
      description,
      brand,
      buyingPrice,
      sellingPrice,
      currentQuantity,
      minStockLevel,
      maxStockLevel,
      unit,
      expiryDate,
      categoryId,
      supplierId,
    } = body;

    if (!name || !categoryId) {
      return NextResponse.json({ error: "Name and category are required" }, { status: 400 });
    }

    if (barcode) {
      const existingBarcode = await prisma.product.findFirst({
        where: { barcode, id: { not: id } },
      });
      if (existingBarcode) {
        return NextResponse.json({ error: "Barcode already exists" }, { status: 400 });
      }
    }

    if (sku) {
      const existingSku = await prisma.product.findFirst({
        where: { sku, id: { not: id } },
      });
      if (existingSku) {
        return NextResponse.json({ error: "SKU already exists" }, { status: 400 });
      }
    }

    const product = await prisma.product.update({
      where: { id },
      data: {
        barcode: barcode || null,
        sku: sku || null,
        name,
        description,
        brand,
        buyingPrice,
        sellingPrice,
        currentQuantity,
        minStockLevel,
        maxStockLevel,
        unit,
        expiryDate: expiryDate ? new Date(expiryDate) : null,
        categoryId,
        supplierId: supplierId || null,
      },
    });

    return NextResponse.json(product);
  } catch (error) {
    console.error("Error updating product:", error);
    return NextResponse.json({ error: "Failed to update product" }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth();

  if (!session || (session.user?.role !== "ADMIN" && session.user?.role !== "MANAGER")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { id } = await params;

    const product = await prisma.product.update({
      where: { id },
      data: { isActive: false },
    });

    return NextResponse.json(product);
  } catch (error) {
    console.error("Error deactivating product:", error);
    return NextResponse.json({ error: "Failed to deactivate product" }, { status: 500 });
  }
}
