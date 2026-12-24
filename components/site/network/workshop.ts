import type { Order } from "./builder.worker";

/**
 * Confie une construction à un worker, le temps d'une réponse ; `here` la fait
 * sur le fil principal s'il est refusé. Rend de quoi l'abandonner.
 */
export function build<Result>(order: Exclude<Order, unknown[]>, here: () => Promise<Result>, ready: (result: Result) => void): () => void {
  let stopped = false;
  const take = (result: Result) => {
    if (!stopped) ready(result);
  };
  const fallback = () => void here().then(take);
  let worker: Worker | null = null;
  try {
    worker = new Worker(new URL("./builder.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (event: MessageEvent<Result>) => {
      take(event.data);
      worker?.terminate();
    };
    worker.onerror = fallback;
    worker.postMessage(order);
  } catch {
    fallback();
  }
  return () => {
    stopped = true;
    worker?.terminate();
  };
}
