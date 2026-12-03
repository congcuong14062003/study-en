"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { billingOrderPath, isOpenTransferOrder, type TransferOrder } from "@/lib/billing";
import { api } from "@/lib/utils";

const pendingOrders = new Map<string, string>();

function pendingOrderKey(userId: string) {
  return `pending-premium-order:${userId}`;
}

function watchedOrder(userId: string) {
  try {
    return sessionStorage.getItem(pendingOrderKey(userId)) ?? pendingOrders.get(userId) ?? null;
  } catch {
    return pendingOrders.get(userId) ?? null;
  }
}

export function watchPaymentOrder(order: Pick<TransferOrder, "userId" | "id">) {
  pendingOrders.set(order.userId, order.id);
  try {
    sessionStorage.setItem(pendingOrderKey(order.userId), order.id);
  } catch {
    // In-memory tracking also covers browsers that block session storage.
  }
}

function clearWatchedOrder(userId: string) {
  pendingOrders.delete(userId);
  try {
    sessionStorage.removeItem(pendingOrderKey(userId));
  } catch {
    // The in-memory entry has already been cleared.
  }
}

export function PaymentWatcher({ userId }: { userId: string }) {
  const router = useRouter();

  useEffect(() => {
    let inFlight: AbortController | undefined;
    async function check() {
      const orderId = watchedOrder(userId);
      if (!orderId || inFlight || document.visibilityState !== "visible") return;

      const controller = new AbortController();
      inFlight = controller;
      try {
        const { order } = await api<{ order: TransferOrder | null }>(
          `/billing/orders/${encodeURIComponent(orderId)}`,
          { signal: controller.signal, cache: "no-store" },
        );
        if (controller.signal.aborted || watchedOrder(userId) !== orderId || document.visibilityState !== "visible") return;
        if (order && isOpenTransferOrder(order.status)) return;

        clearWatchedOrder(userId);
        if (order?.status === "paid") {
          const path = billingOrderPath(order.id);
          if (window.location.pathname === "/billing") {
            if (`${window.location.pathname}${window.location.search}` === path) router.refresh();
            else router.replace(path);
          } else {
            router.push(path);
          }
        }
      } catch {
        // Retry during the next check if the request failed.
      } finally {
        inFlight = undefined;
      }
    }

    void check();
    const timer = window.setInterval(check, 5000);
    document.addEventListener("visibilitychange", check);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
      inFlight?.abort();
    };
  }, [router, userId]);

  return null;
}
