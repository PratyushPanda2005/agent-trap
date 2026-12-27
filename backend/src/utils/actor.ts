import { AsyncLocalStorage } from "node:async_hooks";

/** The signed-in person behind the current request, for the audit trail. */
export const actorStorage = new AsyncLocalStorage<string>();
export const currentActor = () => actorStorage.getStore();
