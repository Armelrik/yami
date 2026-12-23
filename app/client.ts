"use client";
import { useCallback, useEffect, useRef, useState } from "react";
export async function api(body?: object, method = "POST", url = "/api/orders") {
  const res = await fetch(
    url,
    body
      ? {
          method,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {},
  );
  if (!res.ok) throw Error();
  return res.json();
}
// Recharge les commandes toutes les 5 s tant que la vue est active et visible.
export function usePolling<T>(
  active: boolean,
  onData: (orders: T[]) => void,
  url?: string,
) {
  const handler = useRef(onData),
    latest = useRef(0),
    [offline, setOffline] = useState(false);
  useEffect(() => {
    handler.current = onData;
  });
  const refresh = useCallback(async () => {
    const turn = ++latest.current;
    try {
      const orders = await api(undefined, undefined, url);
      // Une réponse plus ancienne ne doit pas écraser la plus récente.
      if (turn !== latest.current) return;
      handler.current(orders);
      setOffline(false);
    } catch {
      if (turn === latest.current) setOffline(true);
    }
  }, [url]);
  useEffect(() => {
    if (!active) return;
    refresh();
    const timer = setInterval(() => {
      if (!document.hidden) refresh();
    }, 5000);
    return () => {
      clearInterval(timer);
      latest.current++;
    };
  }, [active, refresh]);
  return { refresh, offline };
}
