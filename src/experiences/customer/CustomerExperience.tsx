"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import * as Dialog from "@radix-ui/react-dialog";
import {
  CheckCircle2,
  Download,
  Heart,
  LogOut,
  MapPin,
  Package,
  Plus,
  ScanLine,
  Search,
  ShoppingBag,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import type {
  Address,
  Category,
  MedicineProduct,
  Order,
  Prescription,
} from "@/types/domain";
import { formatINR, formatIST } from "@/lib/utils";
import { BrandLogo } from "@/components/primitives/BrandLogo";
import {
  Badge,
  Button,
  EmptyState,
  Input,
  Label,
  Panel,
  PrescriptionBadge,
} from "@/components/primitives/ui";
import { MedicineIntelligenceBar } from "@/components/intelligence/MedicineIntelligenceBar";
import { NotificationsPopover } from "@/components/shared/NotificationsPopover";
import { useAuth } from "@/components/shared/AppProviders";

interface CartLine {
  productId: string;
  quantity: number;
  lineTotalPaise: number;
  product: MedicineProduct;
}

export function CustomerExperience() {
  const { user, signOut, openCommandPalette, openAssistant } = useAuth();
  const [tab, setTab] = useState<"shop" | "orders" | "wishlist" | "addresses" | "compare">("shop");
  const [products, setProducts] = useState<MedicineProduct[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [activeCat, setActiveCat] = useState("all");
  const [cartLines, setCartLines] = useState<CartLine[]>([]);
  const [cartSubtotal, setCartSubtotal] = useState(0);
  const [cartTax, setCartTax] = useState(0);
  const [cartRxRequired, setCartRxRequired] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [orders, setOrders] = useState<Order[]>([]);
  const [wishlistIds, setWishlistIds] = useState<string[]>([]);
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [prescriptions, setPrescriptions] = useState<Prescription[]>([]);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [toast, setToast] = useState<string | null>(null);

  // Checkout state
  const [selectedAddressId, setSelectedAddressId] = useState("");
  const [selectedRxId, setSelectedRxId] = useState("");
  const [couponCode, setCouponCode] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"demo_upi" | "demo_card" | "demo_netbanking" | "demo_cod">("demo_upi");
  const [checkingOut, setCheckingOut] = useState(false);

  // New address form
  const [addrLabel, setAddrLabel] = useState("Home");
  const [addrName, setAddrName] = useState("");
  const [addrPhone, setAddrPhone] = useState("");
  const [addrLine1, setAddrLine1] = useState("");
  const [addrCity, setAddrCity] = useState("Bengaluru");
  const [addrState, setAddrState] = useState("Karnataka");
  const [addrPin, setAddrPin] = useState("560038");

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const loadAll = useCallback(async () => {
    const [pRes, cRes, oRes, wRes, aRes, rxRes] = await Promise.all([
      fetch("/api/products"),
      fetch("/api/cart"),
      fetch("/api/orders"),
      fetch("/api/wishlist"),
      fetch("/api/addresses"),
      fetch("/api/prescriptions"),
    ]);
    const [pJ, cJ, oJ, wJ, aJ, rxJ] = await Promise.all([
      pRes.json(),
      cRes.json(),
      oRes.json(),
      wRes.json(),
      aRes.json(),
      rxRes.json(),
    ]);
    if (pJ.ok) {
      setProducts(pJ.data.products ?? []);
      setCategories(pJ.data.categories ?? []);
    }
    if (cJ.ok) {
      setCartLines(cJ.data.items ?? []);
      setCartSubtotal(cJ.data.subtotalPaise ?? 0);
      setCartTax(cJ.data.taxPaise ?? 0);
      setCartRxRequired(Boolean(cJ.data.prescriptionRequired));
    }
    if (oJ.ok) setOrders(oJ.data ?? []);
    if (wJ.ok) setWishlistIds(wJ.data.productIds ?? []);
    if (aJ.ok) {
      const list = aJ.data ?? [];
      setAddresses(list);
      if (list[0] && !selectedAddressId) setSelectedAddressId(list[0].id);
    }
    if (rxJ.ok) setPrescriptions(rxJ.data ?? []);
  }, [selectedAddressId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const updateCart = async (productId: string, quantity: number) => {
    const res = await fetch("/api/cart", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ productId, quantity }),
    });
    const json = await res.json();
    if (json.ok) {
      setCartLines(json.data.items ?? []);
      setCartSubtotal(json.data.subtotalPaise ?? 0);
      setCartTax(json.data.taxPaise ?? 0);
      setCartRxRequired(Boolean(json.data.prescriptionRequired));
      if (quantity > 0) flash("Cart updated.");
    }
  };

  const toggleWishlist = async (productId: string) => {
    const res = await fetch("/api/wishlist", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ productId }),
    });
    const json = await res.json();
    if (json.ok) {
      setWishlistIds(json.data.productIds ?? []);
      flash(json.data.saved ? "Saved to wishlist." : "Removed from wishlist.");
    }
  };

  const toggleCompare = (productId: string) => {
    setCompareIds((prev) =>
      prev.includes(productId)
        ? prev.filter((id) => id !== productId)
        : prev.length >= 4
          ? prev
          : [...prev, productId]
    );
  };

  const checkout = async () => {
    if (!selectedAddressId) {
      flash("Add or select a delivery address first.");
      setCartOpen(false);
      setTab("addresses");
      return;
    }
    setCheckingOut(true);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          addressId: selectedAddressId,
          paymentMethod,
          couponCode: couponCode.trim() || null,
          prescriptionId: selectedRxId || null,
          idempotencyKey: `chk-${Date.now()}`,
        }),
      });
      const json = await res.json();
      if (!json.ok) {
        flash(json.error?.message ?? "Checkout failed");
        return;
      }
      flash(`Order ${json.data.order.orderNumber} placed!`);
      setCartOpen(false);
      setCouponCode("");
      await loadAll();
      setTab("orders");
    } finally {
      setCheckingOut(false);
    }
  };

  const addAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/addresses", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        label: addrLabel,
        recipientName: addrName,
        phone: addrPhone,
        line1: addrLine1,
        city: addrCity,
        state: addrState,
        pincode: addrPin,
        isDefault: true,
      }),
    });
    const json = await res.json();
    if (json.ok) {
      flash("Address saved.");
      setAddrName("");
      setAddrPhone("");
      setAddrLine1("");
      await loadAll();
    } else {
      flash(json.error?.message ?? "Invalid address");
    }
  };

  const cancelOrder = async (orderId: string) => {
    const res = await fetch(`/api/orders/${orderId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "cancel", reason: "Cancelled from Storefront" }),
    });
    const json = await res.json();
    if (json.ok) {
      flash("Order cancelled and reserved stock released.");
      await loadAll();
    } else {
      flash(json.error?.message ?? "Could not cancel order");
    }
  };

  const visibleProducts = products.filter(
    (p) => activeCat === "all" || p.categorySlug === activeCat
  );
  const totalCartCount = cartLines.reduce((sum, l) => sum + l.quantity, 0);

  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      {/* Horizontal Consumer Storefront Navigation — intentionally NO enterprise sidebar */}
      <header className="sticky top-0 z-40 border-b border-border bg-surface/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-6">
            <Link href="/"><BrandLogo subtitle="Store" /></Link>
            <nav className="hidden items-center gap-1 md:flex">
              {[
                { id: "shop" as const, label: "Shop" },
                { id: "orders" as const, label: `Orders (${orders.length})` },
                { id: "wishlist" as const, label: `Saved (${wishlistIds.length})` },
                { id: "compare" as const, label: `Compare (${compareIds.length})` },
                { id: "addresses" as const, label: "Addresses" },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    tab === t.id ? "bg-pine-soft text-pine" : "text-ink-muted hover:text-ink"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={openCommandPalette}
              className="hidden h-8.5 items-center gap-1.5 rounded-md border border-border bg-canvas px-2.5 text-xs text-ink-subtle hover:text-ink sm:inline-flex"
            >
              <Search className="h-3.5 w-3.5" />
              <span className="font-mono text-[10px]">Ctrl K</span>
            </button>
            <Link href="/mediscan" className="hidden sm:inline-flex">
              <Button size="sm" variant="outline"><ScanLine className="h-3.5 w-3.5" /> MediScan</Button>
            </Link>
            <button
              type="button"
              onClick={openAssistant}
              className="inline-flex h-8.5 w-8.5 items-center justify-center rounded-md border border-border bg-surface text-pine hover:bg-pine-soft"
              aria-label="Open Assistant"
            >
              <Sparkles className="h-3.5 w-3.5" />
            </button>
            <NotificationsPopover />
            <Button size="sm" onClick={() => setCartOpen(true)}>
              <ShoppingBag className="h-3.5 w-3.5" />
              <span>{totalCartCount}</span>
            </Button>
            <Button size="icon" variant="ghost" onClick={() => void signOut()} aria-label="Sign out">
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </header>

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-lg border border-pine-border bg-pine px-4 py-2.5 text-xs font-medium text-white shadow-lg">
          <CheckCircle2 className="h-4 w-4" /> {toast}
        </div>
      )}

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
        {/* Prominent Centered Intelligent Search Ribbon */}
        <section className="mb-8 rounded-2xl border border-border bg-surface p-6 sm:p-8">
          <div className="mx-auto max-w-3xl text-center">
            <p className="font-mono text-[10.5px] font-semibold uppercase tracking-wider text-pine">
              Welcome back, {user?.fullName ?? "Customer"}
            </p>
            <h1 className="mt-1 font-serif text-3xl text-ink sm:text-4xl">
              Discover verified healthcare essentials
            </h1>
            <div className="mt-5 text-left">
              <MedicineIntelligenceBar
                renderActions={(item) =>
                  item.commercialProduct && item.inStock ? (
                    <Button
                      size="sm"
                      onClick={() => void updateCart(item.commercialProduct!.id, 1)}
                    >
                      <Plus className="h-3.5 w-3.5" /> Add
                    </Button>
                  ) : (
                    <Link href={`/medicines/${item.reference.id}`}>
                      <Button size="sm" variant="outline">View Ref</Button>
                    </Link>
                  )
                }
              />
            </div>
          </div>
        </section>

        {tab === "shop" && (
          <>
            <div className="mb-6 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveCat("all")}
                className={`rounded-full border px-3.5 py-1.5 text-xs font-medium ${
                  activeCat === "all" ? "border-pine bg-pine text-white" : "border-border bg-surface text-ink-muted"
                }`}
              >
                All ({products.length})
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setActiveCat(cat.slug)}
                  className={`rounded-full border px-3.5 py-1.5 text-xs font-medium ${
                    activeCat === cat.slug ? "border-pine bg-pine text-white" : "border-border bg-surface text-ink-muted"
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>

            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {visibleProducts.map((p) => {
                const avail = p.stockQuantity - p.reservedQuantity;
                const saved = wishlistIds.includes(p.id);
                const comparing = compareIds.includes(p.id);
                return (
                  <Panel key={p.id} className="group flex flex-col overflow-hidden transition-colors hover:border-pine">
                    <Link href={`/medicines/${p.id}`} className="aspect-[4/3] overflow-hidden border-b border-border bg-stone">
                      {p.imageUrl && (
                        <img src={p.imageUrl} alt={p.displayName} className="h-full w-full object-cover transition-transform group-hover:scale-[1.02]" />
                      )}
                    </Link>
                    <div className="flex flex-1 flex-col p-4">
                      <div className="flex items-start justify-between gap-2">
                        <Link href={`/medicines/${p.id}`} className="text-sm font-semibold text-ink hover:text-pine line-clamp-1">
                          {p.displayName}
                        </Link>
                        <PrescriptionBadge cls={p.prescriptionClass} />
                      </div>
                      <p className="mt-1 text-xs text-ink-muted line-clamp-1">{p.saltComposition}</p>
                      <p className="mt-0.5 text-[11px] text-ink-subtle">{p.packageSize}</p>
                      <div className="mt-4 flex items-center justify-between border-t border-border pt-3 mt-auto">
                        <span className="font-mono text-sm font-semibold text-ink tabular-nums">
                          {formatINR(p.sellingPricePaise)}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => void toggleWishlist(p.id)}
                            className={`rounded p-1.5 hover:bg-stone ${saved ? "text-vermilion" : "text-ink-subtle"}`}
                            aria-label="Wishlist"
                          >
                            <Heart className="h-3.5 w-3.5" fill={saved ? "currentColor" : "none"} />
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleCompare(p.id)}
                            className={`rounded px-1.5 py-1 font-mono text-[10px] border ${comparing ? "border-pine bg-pine-soft text-pine" : "border-border text-ink-subtle"}`}
                          >
                            {comparing ? "Added" : "Cmp"}
                          </button>
                          <Button
                            size="sm"
                            disabled={avail <= 0}
                            onClick={() => void updateCart(p.id, (cartLines.find((l) => l.productId === p.id)?.quantity ?? 0) + 1)}
                          >
                            Add
                          </Button>
                        </div>
                      </div>
                    </div>
                  </Panel>
                );
              })}
            </div>
          </>
        )}

        {tab === "orders" && (
          <div className="space-y-4">
            <h2 className="font-serif text-2xl text-ink">Order History &amp; Invoices</h2>
            {orders.length === 0 ? (
              <EmptyState
                icon={<Package className="h-5 w-5" />}
                title="No orders yet"
                description="Add OTC or prescription items to your cart to place a demonstration order."
                action={<Button onClick={() => setTab("shop")}>Browse Store</Button>}
              />
            ) : (
              orders.map((order) => (
                <Panel key={order.id} className="p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-semibold text-ink">{order.orderNumber}</span>
                        <Badge tone={order.status === "delivered" ? "pine" : order.status === "cancelled" ? "vermilion" : "amber"}>
                          {order.status.replace(/_/g, " ")}
                        </Badge>
                        {order.prescriptionRequired && <Badge tone="cobalt">Rx Verified: {order.prescriptionStatus}</Badge>}
                      </div>
                      <p className="mt-1 text-xs text-ink-muted">{formatIST(order.createdAt)} · {order.items.length} item(s)</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-base font-semibold text-ink tabular-nums mr-2">
                        {formatINR(order.totalPaise)}
                      </span>
                      <a href={`/api/orders/${order.id}/invoice`} target="_blank" rel="noreferrer">
                        <Button size="sm" variant="outline"><Download className="h-3.5 w-3.5" /> Invoice PDF</Button>
                      </a>
                      {!["delivered", "cancelled", "refunded"].includes(order.status) && (
                        <Button size="sm" variant="ghost" onClick={() => void cancelOrder(order.id)}>
                          Cancel
                        </Button>
                      )}
                    </div>
                  </div>
                  <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {order.items.map((item) => (
                      <div key={item.productId} className="rounded-md bg-canvas px-3 py-2 text-xs">
                        <div className="font-medium text-ink">{item.name}</div>
                        <div className="text-ink-subtle">Qty {item.quantity} · {formatINR(item.lineTotalPaise)}</div>
                      </div>
                    ))}
                  </div>
                </Panel>
              ))
            )}
          </div>
        )}

        {tab === "wishlist" && (
          <div>
            <h2 className="mb-4 font-serif text-2xl text-ink">Saved Medicines</h2>
            {wishlistIds.length === 0 ? (
              <EmptyState icon={<Heart className="h-5 w-5" />} title="Wishlist is empty" description="Tap the heart icon on any medicine to save it here." />
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {products.filter((p) => wishlistIds.includes(p.id)).map((p) => (
                  <Panel key={p.id} className="flex items-center justify-between p-4">
                    <div>
                      <div className="text-sm font-semibold text-ink">{p.displayName}</div>
                      <div className="font-mono text-xs text-pine">{formatINR(p.sellingPricePaise)}</div>
                    </div>
                    <Button size="sm" onClick={() => void updateCart(p.id, 1)}>Add</Button>
                  </Panel>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === "compare" && (
          <div>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-serif text-2xl text-ink">Factual Medicine Comparison</h2>
              {compareIds.length > 0 && (
                <Button size="sm" variant="ghost" onClick={() => setCompareIds([])}>Clear</Button>
              )}
            </div>
            {compareIds.length === 0 ? (
              <EmptyState icon={<Search className="h-5 w-5" />} title="Select up to 4 products" description="Click 'Cmp' on product cards in the Shop tab to compare salts, strength, pricing, and Rx status." />
            ) : (
              <Panel className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-left text-xs">
                  <thead className="border-b border-border bg-canvas font-mono text-[10px] uppercase text-ink-subtle">
                    <tr>
                      <th className="px-4 py-3">Field</th>
                      {products.filter((p) => compareIds.includes(p.id)).map((p) => (
                        <th key={p.id} className="px-4 py-3 text-ink">{p.displayName}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {[
                      { label: "Composition", fn: (p: MedicineProduct) => p.saltComposition },
                      { label: "Strength", fn: (p: MedicineProduct) => p.strength },
                      { label: "Form", fn: (p: MedicineProduct) => p.dosageForm },
                      { label: "Manufacturer", fn: (p: MedicineProduct) => p.manufacturerName },
                      { label: "Rx Class", fn: (p: MedicineProduct) => p.prescriptionClass },
                      { label: "Price", fn: (p: MedicineProduct) => formatINR(p.sellingPricePaise) },
                      { label: "Stock", fn: (p: MedicineProduct) => String(p.stockQuantity - p.reservedQuantity) },
                    ].map((row) => (
                      <tr key={row.label}>
                        <td className="px-4 py-3 font-medium text-ink-muted">{row.label}</td>
                        {products.filter((p) => compareIds.includes(p.id)).map((p) => (
                          <td key={p.id} className="px-4 py-3 text-ink">{row.fn(p)}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="border-t border-border bg-amber-soft px-4 py-2.5 text-[11px] text-amber">
                  Factual comparison only — similar products are not automatically clinically interchangeable.
                </div>
              </Panel>
            )}
          </div>
        )}

        {tab === "addresses" && (
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="space-y-3 lg:col-span-7">
              <h2 className="font-serif text-2xl text-ink">Saved Delivery Addresses</h2>
              {addresses.map((a) => (
                <Panel key={a.id} className="flex items-start justify-between p-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <MapPin className="h-3.5 w-3.5 text-pine" />
                      <span className="text-sm font-semibold text-ink">{a.label}</span>
                      {a.isDefault && <Badge tone="pine">Default</Badge>}
                    </div>
                    <p className="mt-1 text-xs text-ink">{a.recipientName} · {a.phone}</p>
                    <p className="text-xs text-ink-muted">{a.line1}, {a.city}, {a.state} - {a.pincode}</p>
                  </div>
                </Panel>
              ))}
            </div>
            <Panel className="p-5 lg:col-span-5">
              <h3 className="text-sm font-semibold text-ink">Add New Address</h3>
              <form onSubmit={(e) => void addAddress(e)} className="mt-4 space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div><Label>Label</Label><Input value={addrLabel} onChange={(e) => setAddrLabel(e.target.value)} className="mt-1" /></div>
                  <div><Label>Phone</Label><Input required value={addrPhone} onChange={(e) => setAddrPhone(e.target.value)} className="mt-1" /></div>
                </div>
                <div><Label>Recipient Name</Label><Input required value={addrName} onChange={(e) => setAddrName(e.target.value)} className="mt-1" /></div>
                <div><Label>Street Address</Label><Input required value={addrLine1} onChange={(e) => setAddrLine1(e.target.value)} className="mt-1" /></div>
                <div className="grid grid-cols-3 gap-2">
                  <div><Label>City</Label><Input required value={addrCity} onChange={(e) => setAddrCity(e.target.value)} className="mt-1" /></div>
                  <div><Label>State</Label><Input required value={addrState} onChange={(e) => setAddrState(e.target.value)} className="mt-1" /></div>
                  <div><Label>Pincode</Label><Input required value={addrPin} onChange={(e) => setAddrPin(e.target.value)} className="mt-1 font-mono" /></div>
                </div>
                <Button type="submit" className="w-full">Save Address</Button>
              </form>
            </Panel>
          </div>
        )}
      </main>

      {/* Slide-over Shopping Cart & Checkout Drawer */}
      <Dialog.Root open={cartOpen} onOpenChange={setCartOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-ink/30 backdrop-blur-[1px]" />
          <Dialog.Content className="fixed bottom-0 right-0 top-0 z-50 flex w-full max-w-md flex-col border-l border-border-strong bg-surface shadow-2xl">
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
              <Dialog.Title className="text-sm font-semibold text-ink">
                Shopping Cart ({totalCartCount})
              </Dialog.Title>
              <button type="button" onClick={() => setCartOpen(false)} className="rounded p-1 hover:bg-stone">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4">
              {cartLines.length === 0 ? (
                <EmptyState icon={<ShoppingBag className="h-5 w-5" />} title="Your cart is empty" description="Search or browse medicines to add items." />
              ) : (
                <div className="space-y-4">
                  {cartLines.map((line) => (
                    <div key={line.productId} className="flex items-center gap-3 rounded-lg border border-border bg-canvas p-3">
                      <div className="flex-1 min-w-0">
                        <div className="truncate text-xs font-semibold text-ink">{line.product.displayName}</div>
                        <div className="font-mono text-[11px] text-pine">{formatINR(line.lineTotalPaise)}</div>
                      </div>
                      <div className="flex items-center gap-1">
                        <button type="button" className="h-7 w-7 rounded border border-border bg-surface text-xs" onClick={() => void updateCart(line.productId, line.quantity - 1)}>−</button>
                        <span className="w-6 text-center font-mono text-xs">{line.quantity}</span>
                        <button type="button" className="h-7 w-7 rounded border border-border bg-surface text-xs" onClick={() => void updateCart(line.productId, line.quantity + 1)}>+</button>
                        <button type="button" className="ml-1 rounded p-1 text-ink-subtle hover:text-vermilion" onClick={() => void updateCart(line.productId, 0)}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}

                  <div className="space-y-3 border-t border-border pt-4">
                    <div>
                      <Label>Delivery Address</Label>
                      <select
                        value={selectedAddressId}
                        onChange={(e) => setSelectedAddressId(e.target.value)}
                        className="mt-1 h-9 w-full rounded-md border border-border bg-surface px-2.5 text-xs"
                      >
                        {addresses.length === 0 && <option value="">No saved address</option>}
                        {addresses.map((a) => (
                          <option key={a.id} value={a.id}>{a.label} — {a.line1}, {a.city}</option>
                        ))}
                      </select>
                    </div>

                    {cartRxRequired && (
                      <div className="rounded-md border border-[#ecc4b5] bg-vermilion-soft p-3">
                        <Label className="text-vermilion">Prescription Required (Schedule H / Rx)</Label>
                        <select
                          value={selectedRxId}
                          onChange={(e) => setSelectedRxId(e.target.value)}
                          className="mt-1.5 h-9 w-full rounded-md border border-[#ecc4b5] bg-surface px-2 text-xs"
                        >
                          <option value="">Select attached prescription…</option>
                          {prescriptions.map((rx) => (
                            <option key={rx.id} value={rx.id}>{rx.prescriptionCode} ({rx.status})</option>
                          ))}
                        </select>
                        <Link href="/prescriptions/upload" className="mt-1.5 inline-block text-[11px] font-medium text-vermilion underline">
                          Upload new prescription →
                        </Link>
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <Label>Coupon (CARE10)</Label>
                        <Input value={couponCode} onChange={(e) => setCouponCode(e.target.value)} placeholder="CARE10" className="mt-1 font-mono text-xs" />
                      </div>
                      <div>
                        <Label>Demo Payment</Label>
                        <select
                          value={paymentMethod}
                          onChange={(e) => setPaymentMethod(e.target.value as typeof paymentMethod)}
                          className="mt-1 h-9.5 w-full rounded-md border border-border bg-surface px-2 text-xs"
                        >
                          <option value="demo_upi">Simulated UPI</option>
                          <option value="demo_card">Simulated Card</option>
                          <option value="demo_netbanking">NetBanking (Demo)</option>
                          <option value="demo_cod">Pay on Delivery (Demo)</option>
                        </select>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {cartLines.length > 0 && (
              <div className="border-t border-border bg-canvas p-5 space-y-2.5">
                <div className="flex justify-between text-xs text-ink-muted">
                  <span>Subtotal</span><span className="font-mono">{formatINR(cartSubtotal)}</span>
                </div>
                <div className="flex justify-between text-xs text-ink-muted">
                  <span>Estimated GST</span><span className="font-mono">{formatINR(cartTax)}</span>
                </div>
                <div className="flex justify-between border-t border-border pt-2 text-sm font-semibold text-ink">
                  <span>Total (Demo INR)</span><span className="font-mono">{formatINR(cartSubtotal + cartTax)}</span>
                </div>
                <Button className="w-full" disabled={checkingOut} onClick={() => void checkout()}>
                  {checkingOut ? "Reserving Stock…" : "Place Demonstration Order"}
                </Button>
                <p className="text-center text-[10px] text-ink-subtle">
                  No real payment card, CVV, or UPI PIN is collected.
                </p>
              </div>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
