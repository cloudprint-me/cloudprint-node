import { CloudPrintError, TransportError } from "./errors.js";
import type { RequestOptions } from "./http.js";
import type { ListParams } from "./input.js";
import type { Page } from "./models.js";

export interface Paginated<T, P extends ListParams> {
  list(params?: P, options?: RequestOptions): Promise<Page<T>>;
  iterate(params?: P, options?: RequestOptions): AsyncGenerator<T>;
}

export function paginated<T, P extends ListParams = ListParams>(
  list: Paginated<T, P>["list"],
): Paginated<T, P> {
  function iterate(params?: P, options?: RequestOptions): AsyncGenerator<T> {
    const query = { ...params } as P;
    const opts = { ...options };
    return items();

    async function* items() {
      const seen = new Set<string>();
      if (query.cursor != null) seen.add(query.cursor);
      for (;;) {
        const page = await list(query, opts);
        if (page.nextCursor !== null && seen.has(page.nextCursor))
          throw new CloudPrintError("CloudPrint returned a repeated pagination cursor.");
        for (const item of page.items) {
          if (opts.signal?.aborted) throw new TransportError("aborted", opts.requestId);
          yield item;
        }
        if (page.nextCursor === null) return;
        seen.add(page.nextCursor);
        query.cursor = page.nextCursor;
      }
    }
  }
  return { list, iterate };
}
