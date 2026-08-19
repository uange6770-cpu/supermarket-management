"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";

const MOVEMENT_TYPES = [
  { value: "MANUAL_ADJUSTMENT", label: "Manual Adjustment" },
  { value: "DAMAGED", label: "Damaged" },
  { value: "EXPIRED", label: "Expired" },
  { value: "RETURNED", label: "Returned" },
  { value: "STOCK_TRANSFER", label: "Stock Transfer" },
] as const;

interface Product {
  id: string;
  name: string;
  barcode: string | null;
  currentQuantity: number;
  unit: string;
}

export default function AdjustStockPage() {
  const router = useRouter();
  const [products, setProducts] = useState<Product[]>([]);
  const [filteredProducts, setFilteredProducts] = useState<Product[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [showDropdown, setShowDropdown] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [type, setType] = useState<string>("MANUAL_ADJUSTMENT");
  const [quantity, setQuantity] = useState<string>("");
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/products")
      .then((res) => res.json())
      .then((data) => {
        setProducts(data);
        setFilteredProducts(data);
      });
  }, []);

  useEffect(() => {
    if (searchTerm) {
      const filtered = products.filter(
        (p) =>
          p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
          (p.barcode && p.barcode.includes(searchTerm))
      );
      setFilteredProducts(filtered);
    } else {
      setFilteredProducts(products);
    }
  }, [searchTerm, products]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    if (!selectedProduct) {
      setError("Please select a product");
      return;
    }

    const qty = parseInt(quantity, 10);
    if (isNaN(qty) || qty === 0) {
      setError("Quantity must be a non-zero number");
      return;
    }

    setLoading(true);

    try {
      const res = await fetch("/api/inventory/adjust", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: selectedProduct.id,
          type,
          quantity: qty,
          notes: notes || undefined,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Failed to adjust stock");
        return;
      }

      router.push("/inventory");
      router.refresh();
    } catch {
      setError("An unexpected error occurred");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-neutral-900">Adjust Stock</h2>
        <p className="text-neutral-500">Make manual stock adjustments</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Stock Adjustment</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="p-3 rounded-md bg-red-50 border border-red-200 text-red-700 text-sm">
                {error}
              </div>
            )}

            <div className="space-y-2 relative">
              <Label htmlFor="product">Product</Label>
              <Input
                id="product"
                placeholder="Search product by name or barcode..."
                value={selectedProduct ? selectedProduct.name : searchTerm}
                onChange={(e) => {
                  setSelectedProduct(null);
                  setSearchTerm(e.target.value);
                  setShowDropdown(true);
                }}
                onFocus={() => setShowDropdown(true)}
                onBlur={() => setTimeout(() => setShowDropdown(false), 200)}
              />
              {showDropdown && filteredProducts.length > 0 && !selectedProduct && (
                <div className="absolute z-10 w-full mt-1 bg-white border border-neutral-200 rounded-md shadow-lg max-h-60 overflow-y-auto">
                  {filteredProducts.slice(0, 20).map((product) => (
                    <button
                      key={product.id}
                      type="button"
                      className="w-full text-left px-3 py-2 text-sm hover:bg-neutral-50 border-b last:border-b-0"
                      onMouseDown={() => {
                        setSelectedProduct(product);
                        setSearchTerm("");
                        setShowDropdown(false);
                      }}
                    >
                      <div className="font-medium">{product.name}</div>
                      <div className="text-xs text-neutral-400">
                        Stock: {product.currentQuantity} {product.unit}
                        {product.barcode && ` | ${product.barcode}`}
                      </div>
                    </button>
                  ))}
                </div>
              )}
              {selectedProduct && (
                <div className="text-sm text-neutral-500">
                  Current stock:{" "}
                  <span className="font-medium text-neutral-900">
                    {selectedProduct.currentQuantity} {selectedProduct.unit}
                  </span>
                </div>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="type">Adjustment Type</Label>
              <Select id="type" value={type} onChange={(e) => setType(e.target.value)}>
                {MOVEMENT_TYPES.map((mt) => (
                  <option key={mt.value} value={mt.value}>
                    {mt.label}
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="quantity">Quantity (+ to add, - to remove)</Label>
              <Input
                id="quantity"
                type="number"
                placeholder="e.g. 10 or -5"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                required
              />
              {selectedProduct && quantity && (
                <p className="text-xs text-neutral-500">
                  New stock will be:{" "}
                  <span className="font-medium">
                    {selectedProduct.currentQuantity + parseInt(quantity || "0", 10)}{" "}
                    {selectedProduct.unit}
                  </span>
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="notes">Notes</Label>
              <textarea
                id="notes"
                placeholder="Reason for adjustment..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="flex min-h-[80px] w-full rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm ring-offset-white placeholder:text-neutral-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-950 focus-visible:ring-offset-2"
              />
            </div>

            <div className="flex gap-2 pt-2">
              <Button type="submit" disabled={loading}>
                {loading ? "Processing..." : "Apply Adjustment"}
              </Button>
              <Button type="button" variant="outline" onClick={() => router.back()}>
                Cancel
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
