import {
  inject,
  makeStateKey,
  REQUEST_CONTEXT,
  TransferState,
} from '@angular/core';
import {
  isSsrRequestContext,
  type SsrRequestContext,
} from '@donate/shared/ssr-context';

/** Server-side request context provided by the Fastify server. */
export function injectSsrContext(): null | SsrRequestContext {
  const context = inject(REQUEST_CONTEXT, { optional: true });
  return isSsrRequestContext(context) ? context : null;
}

/**
 * Loads data once: on the server via `fromServer` (direct service call),
 * and in the browser from TransferState, falling back to `fromClient`
 * (HTTP) on client-side navigation.
 */
export async function transferData<T>(
  key: string,
  fromServer: ((ctx: SsrRequestContext) => Promise<T>) | null,
  fromClient: () => Promise<T>,
  options: {
    ctx: null | SsrRequestContext;
    state: TransferState;
  },
): Promise<T> {
  const stateKey = makeStateKey<T>(key);
  const { ctx, state } = options;
  if (ctx && fromServer) {
    const value = await fromServer(ctx);
    state.set(stateKey, value);
    return value;
  }
  if (state.hasKey(stateKey)) {
    const value = state.get(stateKey, null as T);
    state.remove(stateKey);
    return value;
  }
  return fromClient();
}
