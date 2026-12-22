import { GuestMenuSkeleton } from "@/shared/ui/loading";
import { useQuery } from "@tanstack/react-query";
import { List, Loader2, Minus, Plus, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useParams } from "react-router";
import { ApiError } from "@outlett/api-client";
import { apiUrl } from "@outlett/api-client/origin";
import { DINE_IN_ORIGIN, menuOptions, type DineInMenu, type DineInOption, type DineInOrderingStatus } from "@outlett/types/menu";
import { formatINR } from "@core/lib/format";
import { Button } from "@ui/button";
import { NotFoundPage } from "@ui/not-found";

type CartLine = { menuItemId: string; variantId?: string; name: string; price: string; qty: number };

async function guestApi<T>(path: string, { body, signal }: { body?: unknown; signal?: AbortSignal } = {}): Promise<T> {
  const response = await fetch(apiUrl(path), {
    signal, cache: "no-store", credentials: "omit", redirect: "error",
    ...(body !== undefined && { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
  });
  const result = await response.json();
  if (!response.ok) throw new ApiError(response.status, result.message || "The request failed. Try again.");
  return result as T;
}

export default function GuestMenuPage() {
  const { tableId } = useParams();
  const redirect = tableId && import.meta.env.PROD && window.location.origin !== DINE_IN_ORIGIN
    ? new URL(`/dine-in/${encodeURIComponent(tableId)}`, DINE_IN_ORIGIN).href : undefined;
  useEffect(() => { if (redirect) window.location.replace(redirect); }, [redirect]);
  if (!tableId) return <NotFoundPage message="Scan the QR code on your table to open the menu." />;
  if (redirect) return <main className="mx-auto max-w-2xl p-6"><Button asChild><a href={redirect}>Open dine-in menu</a></Button></main>;
  return <GuestTableMenu key={tableId} tableId={tableId} />;
}

function GuestTableMenu({ tableId }: { tableId: string }) {
  const path = `/api/dine-in/${encodeURIComponent(tableId)}`;
  const menu = useQuery({ queryKey: ["dine-in", tableId], queryFn: ({ signal }) => guestApi<DineInMenu>(path, { signal }), retry: false });
  const ordering = useQuery({
    queryKey: ["dine-in", tableId, "status"],
    queryFn: ({ signal }) => guestApi<DineInOrderingStatus>(`${path}/status`, { signal }),
    refetchInterval: 4_000,
    retry: false,
  });
  const session = ordering.data?.session;
  const token = session?.token;
  const [categoryMenu, setCategoryMenu] = useState(false);
  const [cartSession, setCartSession] = useState<string | null>(null);
  const [variantPicker, setVariantPicker] = useState<{ itemId: string; token: string } | null>(null);
  const [draft, setDraft] = useState<{ token: string | undefined; items: CartLine[] }>({ token, items: [] });
  const cart = draft.token === token ? draft.items : [];
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const request = useRef<{ token: string; id: string } | null>(null);
  const data = menu.data;

  async function perform(task: () => Promise<void>) {
    setBusy(true);
    setMessage("");
    setError("");
    try {
      await task();
    } catch (failure) {
      if (failure instanceof ApiError && [401, 409].includes(failure.status)) void ordering.refetch();
      setError(failure instanceof Error ? failure.message : "Try again.");
    } finally {
      setBusy(false);
    }
  }

  if (menu.error instanceof ApiError && menu.error.status === 404) return <NotFoundPage message="This table’s menu is unavailable." />;
  if (!data) return menu.error
    ? <main className="mx-auto max-w-2xl p-6"><p role="alert">{menu.error.message}</p><Button onClick={() => void menu.refetch()}>Try again</Button></main>
    : <GuestMenuSkeleton />;

  const categories = [...new Set(data.items.map((item) => item.category))];
  const unlocked = !ordering.isError && !!session && session.expiresAt > Date.now();
  const quantity = cart.reduce((sum, line) => sum + line.qty, 0);
  const canViewOrder = unlocked && quantity > 0;
  const cartOpen = unlocked && cartSession === token;
  const variantItem = unlocked && variantPicker?.token === token
    ? data.items.find(({ id }) => id === variantPicker?.itemId)
    : undefined;

  function optionQuantity(itemId: string, optionId?: string) {
    return cart.find((line) => line.menuItemId === itemId && line.variantId === optionId)?.qty ?? 0;
  }

  function updateCart(update: (items: CartLine[]) => CartLine[]) {
    request.current = null;
    setDraft((current) => ({ token, items: update(current.token === token ? current.items : []) }));
  }

  function change(menuItemId: string, option: DineInOption, by: number) {
    updateCart((current) => {
      const index = current.findIndex((line) => line.menuItemId === menuItemId && line.variantId === option.id);
      if (index === -1) return by > 0 && current.length < 50 ? [...current, { menuItemId, variantId: option.id, name: option.name, price: option.price, qty: 1 }] : current;
      const qty = current[index].qty + by;
      if (qty < 1) return current.filter((_, at) => at !== index);
      if (qty > 20) return current;
      return current.map((line, at) => at === index ? { ...line, qty } : line);
    });
  }

  function placeOrder() {
    if (!session || !cartOpen || !cart.length || busy || ordering.data?.awaitingReview) return;
    void perform(async () => {
      if (request.current?.token !== session.token) request.current = { token: session.token, id: crypto.randomUUID() };
      await guestApi(`${path}/request`, {
        body: { token: session.token, requestId: request.current.id, items: cart.map(({ menuItemId, variantId, qty }) => ({ menuItemId, variantId, qty })) },
      });
      updateCart(() => []);
      setCartSession(null);
      setMessage("Order sent to staff for review.");
      void ordering.refetch();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }

  return (
    <main className="mx-auto min-h-dvh max-w-2xl px-4 pb-28 pt-6 sm:px-6">
      <header className="mb-5 rounded-2xl bg-primary px-5 py-6 text-primary-foreground">
        <h1 className="text-2xl font-semibold">{data.outlet}</h1>
        <p className="mt-1 text-sm">{data.location} · Table {data.table}</p>
      </header>
      {!unlocked && <div role="status" className="mb-6 rounded-xl border bg-card p-4 text-sm">
        {ordering.isPending ? "Checking whether ordering is open…" : ordering.isError
          ? "Could not check table ordering. Reconnecting…" : "Ordering is locked. Ask a staff member to unlock this table."}
      </div>}
      {unlocked && ordering.data?.awaitingReview && !message && (
        <p role="status" className="mb-4 rounded-lg border bg-card p-3 text-sm">A request from this table is awaiting staff review.</p>
      )}
      {!cartOpen && error && <p role="alert" className="mb-4 text-sm text-destructive">{error}</p>}
      {message && <p role="status" className="mb-4 rounded-lg border bg-card p-3 text-sm">{message}</p>}
      {categories.length === 0 && <p className="text-muted-foreground">This menu has no items yet.</p>}
      {categories.map((category, index) => <section id={`menu-category-${index}`} key={category ?? ""} className="mb-7 scroll-mt-4">
        <h2 className="mb-2 text-lg font-semibold">{category ?? "Other items"}</h2>
        <ul className="divide-y rounded-xl border bg-card px-4">
          {data.items.filter((item) => item.category === category).map((item) => {
            const { id, name, details, price, options = menuOptions(item) } = item;
            const title = details.displayName || name;
            const variants = details.variants ?? [];
            const hasVariants = variants.length > 0;
            const prices = options.length ? options : variants;
            const displayPrice = prices.length ? Math.min(...prices.map((option) => Number(option.price))) : price;
            const baseOption = options.find((option) => option.id === undefined);
            const selectedQuantity = cart.reduce((sum, line) => sum + (line.menuItemId === id ? line.qty : 0), 0);
            return (
              <li key={id} className="flex items-center justify-between gap-4 py-5">
                <div className="min-w-0 space-y-1">
                  <h3 className="break-words text-sm font-semibold leading-snug">{title}</h3>
                  {displayPrice !== null && (
                    <p className="text-xs font-medium tabular-nums">
                      {formatINR(displayPrice, true)}
                    </p>
                  )}
                  {(details.dietary || details.spice !== undefined) && (
                    <p className="text-xs text-muted-foreground">{[details.dietary, details.spice !== undefined && `Spice ${details.spice}/5`].filter(Boolean).join(" · ")}</p>
                  )}
                  {details.description && <p className="text-sm text-muted-foreground">{details.description}</p>}
                  {!options.length && <p className="text-xs text-muted-foreground">Unavailable at this table</p>}
                </div>
                {unlocked && (hasVariants && (options.length > 0 || selectedQuantity > 0) ? (
                  <GuestQuantity name={title} quantity={selectedQuantity} busy={busy} cartFull={cart.length >= 50} opensVariantSheet
                    onChange={() => {
                      if (!token) return;
                      setCategoryMenu(false);
                      setVariantPicker({ itemId: id, token });
                    }} />
                ) : !hasVariants && baseOption && (
                  <GuestQuantity name={title} quantity={optionQuantity(id)} busy={busy} cartFull={cart.length >= 50}
                    onChange={(by) => change(id, baseOption, by)} />
                ))}
              </li>
            );
          })}
        </ul>
      </section>)}
      {variantItem && (
        <GuestVariantSheet item={variantItem} busy={busy} cartFull={cart.length >= 50}
          getQuantity={(id) => optionQuantity(variantItem.id, id)} onChange={(option, by) => change(variantItem.id, option, by)}
          onClose={() => setVariantPicker(null)} />
      )}
      {cartOpen && (
        <GuestOrderDialog cart={cart} busy={busy} error={error}
          awaitingReview={!!ordering.data?.awaitingReview} onClose={() => setCartSession(null)} onPlaceOrder={placeOrder}
          onQuantityChange={(line, by) => change(line.menuItemId, { id: line.variantId, name: line.name, price: line.price }, by)} />
      )}
      {canViewOrder && (
        <div className="pointer-events-none fixed inset-x-0 bottom-[max(1rem,env(safe-area-inset-bottom))] z-20 flex justify-center px-20">
          <Button type="button" size="lg" className="pointer-events-auto rounded-full px-6 shadow-lg" aria-haspopup="dialog" aria-expanded={cartOpen}
            onClick={() => {
              setCategoryMenu(false);
              setCartSession(token ?? null);
            }}>
            View order ({quantity})
          </Button>
        </div>
      )}
      {categories.length > 0 && <div className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-4 z-20 flex flex-col items-end gap-2">
        {categoryMenu && <nav id="dine-in-categories" aria-label="Menu categories" className="max-h-[55vh] w-56 overflow-y-auto rounded-xl border bg-background p-2 shadow-lg">
          {categories.map((category, index) => <a key={category ?? ""} href={`#menu-category-${index}`} onClick={() => setCategoryMenu(false)} className="block rounded-md px-3 py-2 text-sm hover:bg-muted">{category ?? "Other items"}</a>)}
        </nav>}
        <Button variant="default" size="sm" type="button" aria-expanded={categoryMenu} aria-controls={categoryMenu ? "dine-in-categories" : undefined} onClick={() => setCategoryMenu(!categoryMenu)}><List />Menu</Button>
      </div>}
    </main>
  );
}

function GuestQuantity({ name, quantity, busy, cartFull, opensVariantSheet = false, showZero = false, canIncrease = true, onChange }: {
  name: string; quantity: number; busy: boolean; cartFull: boolean; onChange: (by: number) => void;
  opensVariantSheet?: boolean; showZero?: boolean; canIncrease?: boolean;
}) {
  const popup = opensVariantSheet ? "dialog" : undefined;
  const disabled = busy || (!opensVariantSheet && (!canIncrease || quantity >= 20 || (quantity === 0 && cartFull)));
  if (!quantity && !showZero) return (
    <Button type="button" variant="outline" className="min-w-24 shrink-0 border-primary/40 text-primary hover:bg-primary/10 hover:text-primary"
      aria-label={opensVariantSheet ? `Choose variants for ${name}` : `Add ${name}`} aria-haspopup={popup}
      disabled={disabled} onClick={() => onChange(1)}>Add</Button>
  );
  return (
    <div className="inline-flex shrink-0 items-center rounded-md border border-primary/40 bg-primary/5 text-primary">
      <Button type="button" variant="ghost" size="icon" aria-label={opensVariantSheet ? `Choose a variant of ${name} to remove` : `Remove one ${name}`}
        aria-haspopup={popup} disabled={busy || quantity === 0}
        className="size-8 hover:bg-primary/10 hover:text-primary" onClick={() => onChange(-1)}><Minus /></Button>
      <span className="min-w-6 text-center text-sm font-medium tabular-nums">{quantity}</span>
      <Button type="button" variant="ghost" size="icon" aria-label={opensVariantSheet ? `Choose a variant of ${name} to add` : `Add one ${name}`}
        aria-haspopup={popup} disabled={disabled}
        className="size-8 hover:bg-primary/10 hover:text-primary" onClick={() => onChange(1)}><Plus /></Button>
    </div>
  );
}

function useGuestDialog() {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    element.showModal();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      element.close();
      document.body.style.overflow = previousOverflow;
    };
  }, []);
  return dialog;
}

function GuestVariantSheet({ item, busy, cartFull, getQuantity, onChange, onClose }: {
  item: DineInMenu["items"][number]; busy: boolean; cartFull: boolean; getQuantity: (id: string) => number;
  onChange: (option: DineInOption, by: number) => void; onClose: () => void;
}) {
  const dialog = useGuestDialog();
  const options = item.options ?? menuOptions(item);
  return (
    <dialog ref={dialog} aria-labelledby="guest-variant-title"
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
      className="fixed inset-x-0 top-auto bottom-0 mx-auto mb-0 max-h-[85dvh] w-full max-w-2xl overflow-hidden rounded-t-2xl bg-background p-0 text-foreground backdrop:bg-black/50">
      <section className="flex max-h-[85dvh] flex-col">
        <header className="flex shrink-0 items-center justify-between gap-3 border-b px-4 py-4 sm:px-6">
          <div>
            <h2 id="guest-variant-title" className="text-lg font-semibold">{item.details.displayName || item.name}</h2>
            <p className="text-sm text-muted-foreground">Choose variants</p>
          </div>
          <Button type="button" variant="ghost" size="icon" aria-label="Close variants" onClick={onClose}><X /></Button>
        </header>
        <ul className="min-h-0 divide-y overflow-y-auto px-4 sm:px-6">
          {item.details.variants?.map((variant) => {
            const option = options.find(({ id }) => id === variant.id);
            const quantity = getQuantity(variant.id);
            return (
              <li key={variant.id} className="flex items-center justify-between gap-4 py-4">
                <div className="min-w-0">
                  <p className="break-words font-medium">{variant.name}</p>
                  <p className="mt-0.5 text-xs tabular-nums">{formatINR(variant.price, true)}</p>
                  {!option && <p className="text-xs text-muted-foreground">Unavailable at this table</p>}
                </div>
                {(option || quantity > 0) && (
                  <GuestQuantity name={option?.name ?? variant.name} quantity={quantity} busy={busy} cartFull={cartFull} showZero
                    canIncrease={!!option} onChange={(by) => onChange(option ?? { id: variant.id, name: variant.name, price: variant.price }, by)} />
                )}
              </li>
            );
          })}
        </ul>
        <footer className="shrink-0 border-t px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6">
          <Button type="button" className="w-full" onClick={onClose}>Done</Button>
        </footer>
      </section>
    </dialog>
  );
}

function GuestOrderDialog({ cart, busy, error, awaitingReview, onClose, onPlaceOrder, onQuantityChange }: {
  cart: CartLine[]; busy: boolean; error: string; awaitingReview: boolean; onClose: () => void; onPlaceOrder: () => void;
  onQuantityChange: (line: CartLine, by: number) => void;
}) {
  const dialog = useGuestDialog();
  const total = cart.reduce((sum, line) => sum + Math.round(Number(line.price) * 100) * line.qty, 0);

  return (
    <dialog ref={dialog} aria-labelledby="guest-order-title" onCancel={(event) => { event.preventDefault(); onClose(); }}
      className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none bg-background p-0 text-foreground">
      <div className="mx-auto flex h-full max-w-2xl flex-col">
        <header className="flex shrink-0 items-center justify-between gap-3 border-b px-4 py-4 sm:px-6">
          <h2 id="guest-order-title" className="text-xl font-semibold">Your order</h2>
          <Button type="button" variant="ghost" size="icon" aria-label="Close order" onClick={onClose}><X /></Button>
        </header>
        <ul className="min-h-0 flex-1 divide-y overflow-y-auto px-4 sm:px-6">
          {cart.length === 0 && <li className="py-4 text-sm text-muted-foreground">Your order is empty.</li>}
          {cart.map((line) => (
            <li key={`${line.menuItemId}:${line.variantId ?? ""}`} className="flex items-center justify-between gap-4 py-4 text-sm">
              <div className="min-w-0">
                <p className="break-words font-medium">{line.name}</p>
                <p className="mt-1 text-xs tabular-nums">{formatINR(Number(line.price) * line.qty, true)}</p>
              </div>
              <GuestQuantity name={line.name} quantity={line.qty} busy={busy} cartFull={cart.length >= 50}
                onChange={(by) => onQuantityChange(line, by)} />
            </li>
          ))}
        </ul>
        <footer className="shrink-0 space-y-3 border-t px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6">
          <div className="flex justify-between gap-4 font-semibold"><span>Subtotal</span><span className="tabular-nums">{formatINR(total / 100, true)}</span></div>
          {awaitingReview && <p role="status" className="text-sm text-muted-foreground">A request from this table is awaiting staff review.</p>}
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <Button type="button" size="lg" className="w-full" disabled={busy || awaitingReview || cart.length === 0} onClick={onPlaceOrder}>
            {busy && <Loader2 className="animate-spin" />}Place Order
          </Button>
        </footer>
      </div>
    </dialog>
  );
}
