// Stage 4 languages translate the main screens first; anything not yet translated shows in English.

export type DeepPartial<T> = T extends string ? string : T extends readonly (infer U)[] ? readonly DeepPartial<U>[] : { [K in keyof T]?: DeepPartial<T[K]> };

/** English with the translated parts laid over it. Lists are replaced whole, never mixed. */
export function withFallback<T>(base: T, over: DeepPartial<T> | undefined): T {
  if (over === undefined || over === null) return base;
  if (typeof base === "string" || Array.isArray(base)) return over as T;
  const out: Record<string, unknown> = { ...(base as Record<string, unknown>) };
  for (const [k, v] of Object.entries(over as Record<string, unknown>)) {
    if (k in out) out[k] = withFallback(out[k], v as never);
  }
  return out as T;
}
