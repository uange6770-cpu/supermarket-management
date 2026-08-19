import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import Link from "next/link";

export default async function InventoryPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string; categoryId?: string }>;
}) {
  const session = await auth();

  if (!session) {
    redirect("/login");
  }

  const { search, categoryId } = await searchParams;

  const where: Record<string, unknown> = { isActive: true };

  if (search) {
    where.OR = [
      { name: { contains: search, mode: "insensitive" } },
      { barcode: { contains: search, mode: "insensitive" } },
      { brand: { contains: search, mode: "insensitive" } },
    ];
  }

  if (categoryId) {
    where.categoryId = categoryId;
  }

  const [products, categories] = await Promise.all([
    prisma.product.findMany({
      where,
      include: {
        category: { select: { id: true, name: true } },
      },
      orderBy: { name: "asc" },
    }),
    prisma.category.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
    }),
  ]);

  const lowStockProducts = products.filter(
    (p) => p.currentQuantity <= p.minStockLevel
  );

  function getStockStatus(qty: number, min: number, max: number) {
    if (qty <= min) return { label: "Low", variant: "destructive" as const };
    if (qty >= max) return { label: "Over", variant: "warning" as const };
    return { label: "Normal", variant: "success" as const };
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-neutral-900">Inventory</h2>
          <p className="text-neutral-500">Stock levels and movements</p>
        </div>
        {(session.user?.role === "ADMIN" || session.user?.role === "MANAGER") && (
          <div className="flex gap-2">
            <Link href="/inventory/adjust">
              <Button variant="outline">Adjust Stock</Button>
            </Link>
            <Link href="/inventory/movements">
              <Button variant="ghost">View Movements</Button>
            </Link>
          </div>
        )}
      </div>

      {lowStockProducts.length > 0 && (
        <Card className="border-red-200 bg-red-50">
          <CardHeader>
            <CardTitle className="text-red-700 flex items-center gap-2">
              <span>⚠️</span> Low Stock Alerts ({lowStockProducts.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-red-200">
                    <th className="text-left p-3 font-medium">Product</th>
                    <th className="text-left p-3 font-medium">Current Qty</th>
                    <th className="text-left p-3 font-medium">Min Level</th>
                    <th className="text-left p-3 font-medium">Category</th>
                  </tr>
                </thead>
                <tbody>
                  {lowStockProducts.map((product) => (
                    <tr key={product.id} className="border-b border-red-100">
                      <td className="p-3 font-medium">{product.name}</td>
                      <td className="p-3 text-red-600 font-bold">
                        {product.currentQuantity}
                      </td>
                      <td className="p-3">{product.minStockLevel}</td>
                      <td className="p-3 text-neutral-500">{product.category.name}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="flex items-center gap-2">
        <form className="flex gap-2 w-full max-w-2xl" action="/inventory">
          <input
            type="text"
            name="search"
            defaultValue={search || ""}
            placeholder="Search by name, barcode, or brand..."
            className="flex h-10 w-full rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm"
          />
          <select
            name="categoryId"
            defaultValue={categoryId || ""}
            className="flex h-10 rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm"
          >
            <option value="">All Categories</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>
          <Button type="submit" variant="outline">
            Filter
          </Button>
        </form>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Stock Summary ({products.length})</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b">
                  <th className="text-left p-3 font-medium">Product</th>
                  <th className="text-left p-3 font-medium">Category</th>
                  <th className="text-left p-3 font-medium">Current Qty</th>
                  <th className="text-left p-3 font-medium">Min Stock</th>
                  <th className="text-left p-3 font-medium">Max Stock</th>
                  <th className="text-left p-3 font-medium">Status</th>
                  <th className="text-left p-3 font-medium">Unit</th>
                </tr>
              </thead>
              <tbody>
                {products.map((product) => {
                  const status = getStockStatus(
                    product.currentQuantity,
                    product.minStockLevel,
                    product.maxStockLevel
                  );
                  return (
                    <tr key={product.id} className="border-b hover:bg-neutral-50">
                      <td className="p-3 font-medium">
                        <div>
                          <div>{product.name}</div>
                          {product.brand && (
                            <div className="text-xs text-neutral-400">{product.brand}</div>
                          )}
                        </div>
                      </td>
                      <td className="p-3 text-neutral-500">{product.category.name}</td>
                      <td className="p-3">
                        <span
                          className={`font-medium ${
                            product.currentQuantity <= product.minStockLevel
                              ? "text-red-600"
                              : "text-neutral-900"
                          }`}
                        >
                          {product.currentQuantity}
                        </span>
                      </td>
                      <td className="p-3 text-neutral-500">{product.minStockLevel}</td>
                      <td className="p-3 text-neutral-500">{product.maxStockLevel}</td>
                      <td className="p-3">
                        <Badge variant={status.variant}>{status.label}</Badge>
                      </td>
                      <td className="p-3 text-neutral-500">{product.unit}</td>
                    </tr>
                  );
                })}
                {products.length === 0 && (
                  <tr>
                    <td colSpan={7} className="p-3 text-center text-neutral-500">
                      No products found
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
