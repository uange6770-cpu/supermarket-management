"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCurrency } from "@/lib/utils";

interface Product {
  id: string;
  name: string;
  barcode: string | null;
  sku: string | null;
  sellingPrice: { toString(): string };
  currentQuantity: number;
  category: { name: string };
}

interface CartItem {
  product: Product;
  quantity: number;
}

interface SaleResult {
  id: string;
  subtotal: { toString(): string };
  discount: { toString(): string };
  tax: { toString(): string };
  total: { toString(): string };
  paymentMethod: string;
  paymentStatus: string;
  createdAt: string;
  user: { name: string };
  items: {
    quantity: number;
    unitPrice: { toString(): string };
    total: { toString(): string };
    product: { name: string };
  }[];
}

export default function POSPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [discount, setDiscount] = useState("0");
  const [taxRate] = useState(0.15);
  const [paymentMethod, setPaymentMethod] = useState("CASH");
  const [isProcessing, setIsProcessing] = useState(false);
  const [showReceipt, setShowReceipt] = useState(false);
  const [lastSale, setLastSale] = useState<SaleResult | null>(null);
  const [error, setError] = useState("");
  const barcodeInputRef = useRef<HTMLInputElement>(null);

  const fetchProducts = useCallback(async (query: string) => {
    if (!query.trim()) {
      setProducts([]);
      return;
    }
    try {
      const res = await fetch(`/api/products/search?q=${encodeURIComponent(query)}`);
      if (res.ok) {
        const data = await res.json();
        setProducts(data);
      }
    } catch {
      console.error("Failed to search products");
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchProducts(searchQuery);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery, fetchProducts]);

  useEffect(() => {
    barcodeInputRef.current?.focus();
  }, []);

  const addToCart = (product: Product) => {
    setCart((prev) => {
      const existing = prev.find((item) => item.product.id === product.id);
      if (existing) {
        if (existing.quantity >= product.currentQuantity) {
          setError(`Insufficient stock for "${product.name}". Only ${product.currentQuantity} available.`);
          return prev;
        }
        return prev.map((item) =>
          item.product.id === product.id
            ? { ...item, quantity: item.quantity + 1 }
            : item
        );
      }
      if (product.currentQuantity < 1) {
        setError(`"${product.name}" is out of stock.`);
        return prev;
      }
      return [...prev, { product, quantity: 1 }];
    });
    setError("");
    setSearchQuery("");
    barcodeInputRef.current?.focus();
  };

  const handleBarcodeScan = (value: string) => {
    if (!value.trim()) return;
    const found = products.find(
      (p) => p.barcode === value.trim() || p.sku === value.trim()
    );
    if (found) {
      addToCart(found);
      setSearchQuery("");
    } else {
      setError(`No product found with barcode/SKU "${value}"`);
    }
  };

  const updateQuantity = (productId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.product.id === productId) {
            const newQty = item.quantity + delta;
            if (newQty <= 0) return null;
            if (newQty > item.product.currentQuantity) {
              setError(`Insufficient stock for "${item.product.name}". Only ${item.product.currentQuantity} available.`);
              return item;
            }
            setError("");
            return { ...item, quantity: newQty };
          }
          return item;
        })
        .filter(Boolean) as CartItem[]
    );
  };

  const removeFromCart = (productId: string) => {
    setCart((prev) => prev.filter((item) => item.product.id !== productId));
  };

  const getSubtotal = () => {
    return cart.reduce(
      (sum, item) =>
        sum + parseFloat(item.product.sellingPrice.toString()) * item.quantity,
      0
    );
  };

  const getDiscountAmount = () => {
    return parseFloat(discount) || 0;
  };

  const getTax = () => {
    return (getSubtotal() - getDiscountAmount()) * taxRate;
  };

  const getTotal = () => {
    return getSubtotal() - getDiscountAmount() + getTax();
  };

  const handleCompleteSale = async () => {
    if (cart.length === 0) {
      setError("Cart is empty");
      return;
    }

    setIsProcessing(true);
    setError("");

    try {
      const res = await fetch("/api/sales", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: cart.map((item) => ({
            productId: item.product.id,
            quantity: item.quantity,
          })),
          discount: parseFloat(discount) || 0,
          paymentMethod,
        }),
      });

      if (!res.ok) {
        const data = await res.json();
        setError(data.error || "Failed to process sale");
        return;
      }

      const sale = await res.json();
      setLastSale(sale);
      setShowReceipt(true);
      setCart([]);
      setDiscount("0");
      setSearchQuery("");
      setProducts([]);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="h-[calc(100vh-8rem)] flex gap-4">
      {/* Left: Products Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Search Bar */}
        <div className="mb-4">
          <div className="relative">
            <Input
              ref={barcodeInputRef}
              type="text"
              placeholder="Scan barcode or search products by name..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setError("");
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && products.length === 1) {
                  addToCart(products[0]);
                }
              }}
              className="h-12 text-base"
            />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 text-sm">
              {products.length} results
            </span>
          </div>
        </div>

        {error && (
          <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-700 rounded-md text-sm">
            {error}
          </div>
        )}

        {/* Product Grid */}
        <div className="flex-1 overflow-y-auto">
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
            {products.map((product) => {
              const inCart = cart.find((item) => item.product.id === product.id);
              const stock = product.currentQuantity - (inCart?.quantity || 0);

              return (
                <button
                  key={product.id}
                  onClick={() => addToCart(product)}
                  disabled={stock <= 0}
                  className={`p-4 rounded-lg border text-left transition-all hover:shadow-md ${
                    stock <= 0
                      ? "bg-neutral-50 border-neutral-200 opacity-50 cursor-not-allowed"
                      : "bg-white border-neutral-200 hover:border-neutral-400 cursor-pointer"
                  }`}
                >
                  <div className="font-medium text-sm text-neutral-900 truncate">
                    {product.name}
                  </div>
                  <div className="text-xs text-neutral-500 mt-1">
                    {product.category.name}
                  </div>
                  <div className="flex items-center justify-between mt-3">
                    <span className="font-bold text-neutral-900">
                      {formatCurrency(parseFloat(product.sellingPrice.toString()))}
                    </span>
                    <span
                      className={`text-xs font-medium ${
                        stock <= 0
                          ? "text-red-600"
                          : stock <= 5
                          ? "text-orange-600"
                          : "text-green-600"
                      }`}
                    >
                      {stock} in stock
                    </span>
                  </div>
                  {product.barcode && (
                    <div className="text-xs text-neutral-400 mt-1 font-mono">
                      {product.barcode}
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {searchQuery && products.length === 0 && (
            <div className="text-center py-12 text-neutral-500">
              No products found for &quot;{searchQuery}&quot;
            </div>
          )}

          {!searchQuery && cart.length === 0 && (
            <div className="text-center py-16 text-neutral-400">
              <div className="text-4xl mb-4">🛒</div>
              <p className="text-lg">Start scanning or searching for products</p>
              <p className="text-sm mt-1">Type a product name or scan a barcode</p>
            </div>
          )}
        </div>
      </div>

      {/* Right: Cart Sidebar */}
      <div className="w-96 flex-shrink-0">
        <Card className="h-full flex flex-col">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center justify-between">
              <span>Current Sale</span>
              <span className="text-sm font-normal text-neutral-500">
                {cart.length} item{cart.length !== 1 ? "s" : ""}
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent className="flex-1 flex flex-col min-h-0">
            {/* Cart Items */}
            <div className="flex-1 overflow-y-auto space-y-2 min-h-0 mb-4">
              {cart.length === 0 ? (
                <div className="text-center py-8 text-neutral-400 text-sm">
                  Cart is empty
                </div>
              ) : (
                cart.map((item) => (
                  <div
                    key={item.product.id}
                    className="flex items-center gap-2 p-2 bg-neutral-50 rounded-lg"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium text-neutral-900 truncate">
                        {item.product.name}
                      </div>
                      <div className="text-xs text-neutral-500">
                        {formatCurrency(
                          parseFloat(item.product.sellingPrice.toString())
                        )}{" "}
                        each
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() =>
                          updateQuantity(item.product.id, -1)
                        }
                        className="w-7 h-7 rounded bg-neutral-200 hover:bg-neutral-300 flex items-center justify-center text-sm font-bold"
                      >
                        -
                      </button>
                      <span className="w-8 text-center text-sm font-medium">
                        {item.quantity}
                      </span>
                      <button
                        onClick={() =>
                          updateQuantity(item.product.id, 1)
                        }
                        className="w-7 h-7 rounded bg-neutral-200 hover:bg-neutral-300 flex items-center justify-center text-sm font-bold"
                      >
                        +
                      </button>
                    </div>
                    <div className="text-sm font-medium w-20 text-right">
                      {formatCurrency(
                        parseFloat(item.product.sellingPrice.toString()) *
                          item.quantity
                      )}
                    </div>
                    <button
                      onClick={() => removeFromCart(item.product.id)}
                      className="w-7 h-7 rounded hover:bg-red-100 flex items-center justify-center text-red-500 text-sm"
                    >
                      x
                    </button>
                  </div>
                ))
              )}
            </div>

            {/* Totals */}
            <div className="border-t pt-3 space-y-2">
              <div className="flex justify-between text-sm">
                <span className="text-neutral-600">Subtotal</span>
                <span className="font-medium">{formatCurrency(getSubtotal())}</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-neutral-600">Discount</span>
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  value={discount}
                  onChange={(e) => setDiscount(e.target.value)}
                  className="w-24 h-8 text-right text-sm"
                />
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-neutral-600">Tax (15%)</span>
                <span className="font-medium">{formatCurrency(getTax())}</span>
              </div>
              <div className="flex justify-between text-base font-bold border-t pt-2">
                <span>Total</span>
                <span>{formatCurrency(getTotal())}</span>
              </div>
            </div>

            {/* Payment Method */}
            <div className="mt-4">
              <Label className="text-sm font-medium">Payment Method</Label>
              <div className="grid grid-cols-2 gap-2 mt-2">
                {[
                  { value: "CASH", label: "💵 Cash" },
                  { value: "CARD", label: "💳 Card" },
                  { value: "MOBILE_MONEY", label: "📱 Mobile" },
                  { value: "OTHER", label: "🔄 Other" },
                ].map((method) => (
                  <button
                    key={method.value}
                    onClick={() => setPaymentMethod(method.value)}
                    className={`p-2 rounded-lg border text-sm font-medium transition-all ${
                      paymentMethod === method.value
                        ? "border-neutral-900 bg-neutral-900 text-white"
                        : "border-neutral-200 bg-white hover:bg-neutral-50"
                    }`}
                  >
                    {method.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Complete Sale Button */}
            <Button
              onClick={handleCompleteSale}
              disabled={cart.length === 0 || isProcessing}
              className="w-full mt-4 h-12 text-base"
            >
              {isProcessing ? "Processing..." : `Complete Sale - ${formatCurrency(getTotal())}`}
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* Receipt Modal */}
      {showReceipt && lastSale && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl shadow-2xl w-96 max-h-[90vh] overflow-y-auto">
            <div className="p-6 text-center border-b">
              <div className="text-2xl font-bold">SuperMart</div>
              <div className="text-sm text-neutral-500 mt-1">Receipt</div>
            </div>
            <div className="p-6 space-y-4">
              <div className="text-center text-sm text-neutral-600">
                <div>Sale #{lastSale.id.slice(-8).toUpperCase()}</div>
                <div>{new Date(lastSale.createdAt).toLocaleString()}</div>
                <div>Cashier: {lastSale.user.name}</div>
              </div>

              <div className="border-t pt-4 space-y-2">
                {lastSale.items.map((item, idx) => (
                  <div key={idx} className="flex justify-between text-sm">
                    <span>
                      {item.product.name} x{item.quantity}
                    </span>
                    <span>
                      {formatCurrency(parseFloat(item.total.toString()))}
                    </span>
                  </div>
                ))}
              </div>

              <div className="border-t pt-4 space-y-1 text-sm">
                <div className="flex justify-between">
                  <span className="text-neutral-600">Subtotal</span>
                  <span>{formatCurrency(parseFloat(lastSale.subtotal.toString()))}</span>
                </div>
                {parseFloat(lastSale.discount.toString()) > 0 && (
                  <div className="flex justify-between">
                    <span className="text-neutral-600">Discount</span>
                    <span className="text-red-600">
                      -{formatCurrency(parseFloat(lastSale.discount.toString()))}
                    </span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-neutral-600">Tax (15%)</span>
                  <span>{formatCurrency(parseFloat(lastSale.tax.toString()))}</span>
                </div>
                <div className="flex justify-between font-bold text-lg border-t pt-2">
                  <span>Total</span>
                  <span>{formatCurrency(parseFloat(lastSale.total.toString()))}</span>
                </div>
              </div>

              <div className="text-center text-xs text-neutral-500 border-t pt-4">
                <div>Payment: {lastSale.paymentMethod}</div>
                <div className="mt-4">Thank you for your purchase!</div>
              </div>
            </div>
            <div className="p-4 border-t flex gap-2">
              <Button
                variant="outline"
                className="flex-1"
                onClick={() => {
                  window.print();
                }}
              >
                Print
              </Button>
              <Button
                className="flex-1"
                onClick={() => {
                  setShowReceipt(false);
                  setLastSale(null);
                  barcodeInputRef.current?.focus();
                }}
              >
                Close
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
