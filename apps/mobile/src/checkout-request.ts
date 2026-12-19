export async function checkoutRequest(url: string, init: RequestInit): Promise<unknown> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new Error("timeout"));
    }, 20_000);
  });
  try {
    return await Promise.race([
      (async () => {
        const response = await fetch(url, { ...init, signal: controller.signal });
        if (!response.ok) {
          let error: unknown;
          try { error = await response.json(); } catch { throw new Error("Checkout failed"); }
          const code = error && typeof error === "object" && "error" in error ? error.error : undefined;
          throw new Error(typeof code === "string" ? code : "Checkout failed");
        }
        return await response.json();
      })(),
      timeout,
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}
