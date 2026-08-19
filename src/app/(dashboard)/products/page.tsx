import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { formatCurrency } from "@/lib/utils";
import Link from "next/link";

export default async function ProductsPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string; categoryId?: string }>;
}) {
  const session = await auth();

  if (!session) {
    redirect("/login");
  }

  const { search, categoryId } = await searchParams;

  const where: Record<string, unknown> = {};

  if (search) {
    where.OR = [
      { name: { contains: search, mode: "insensitive" } },
      { barcode: { contains: search, mode: "insensitive" } },
      { sku: { contains: search, mode: "insensitive" } },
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
        supplier: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.category.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
    }),
  ]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-neutral-900">Products</h2>
          <p className="text-neutral-500">Manage your inventory</p>
        </div>
        {(session.user?.role === "ADMIN" || session.user?.role === "MANAGER") && (
          <Link href="/products/new">
            <Button>Add Product</Button>
          </Link>
        )}
      </div>

      <div className="flex items-center gap-2">
        <form className="flex gap-2 w-full max-w-2xl" action="/products">
          <input
            type="text"
            name="search"
            defaultValue={search || ""}
            placeholder="Search by name, barcode, SKU, or brand..."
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
            Search
          </Button>
        </form>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>All Products ({products.length})</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b">
                  <th className="text-left p-3 font-medium">Name</th>
                  <th className="text-left p-3 font-medium">Barcode</th>
                  <th className="text-left p-3 font-medium">Category</th>
                  <th className="text-left p-3 font-medium">Buying Price</th>
                  <th className="text-left p-3 font-medium">Selling Price</th>
                  <th className="text-left p-3 font-medium">Qty</th>
                  <th className="text-left p-3 font-medium">Status</th>
                  <th className="text-left p-3 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {products.map((product) => (
                  <tr key={product.id} className="border-b hover:bg-neutral-50">
                    <td className="p-3 font-medium">
                      <div>
                        <div>{product.name}</div>
                        {product.brand && (
                          <div className="text-xs text-neutral-400">{product.brand}</div>
                        )}
                      </div>
                    </td>
                    <td className="p-3 text-neutral-500 font-mono text-xs">
                      {product.barcode || "—"}
                    </td>
                    <td className="p-3 text-neutral-500">
                      {product.category.name}
                    </td>
                    <td className="p-3">
                      {formatCurrency(Number(product.buyingPrice))}
                    </td>
                    <td className="p-3">
                      {formatCurrency(Number(product.sellingPrice))}
                    </td>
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
                    <td className="p-3">
                      <Badge variant={product.isActive ? "success" : "destructive"}>
                        {product.isActive ? "Active" : "Inactive"}
                      </Badge>
                    </td>
                    <td className="p-3">
                      <Link href={`/products/${product.id}`}>
                        <Button variant="ghost" size="sm">Edit</Button>
                      </Link>
                    </td>
                  </tr>
                ))}
                {products.length === 0 && (
                  <tr>
                    <td colSpan={8} className="p-3 text-center text-neutral-500">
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
