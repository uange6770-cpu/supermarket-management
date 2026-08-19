import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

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
    const { name, description } = body;

    if (!name) {
      return NextResponse.json({ error: "Name is required" }, { status: 400 });
    }

    const existing = await prisma.category.findFirst({
      where: { name, id: { not: id } },
    });

    if (existing) {
      return NextResponse.json({ error: "Category name already exists" }, { status: 400 });
    }

    const category = await prisma.category.update({
      where: { id },
      data: { name, description },
    });

    return NextResponse.json(category);
  } catch (error) {
    console.error("Error updating category:", error);
    return NextResponse.json({ error: "Failed to update category" }, { status: 500 });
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

    const category = await prisma.category.update({
      where: { id },
      data: { isActive: false },
    });

    return NextResponse.json(category);
  } catch (error) {
    console.error("Error deactivating category:", error);
    return NextResponse.json({ error: "Failed to deactivate category" }, { status: 500 });
  }
}
