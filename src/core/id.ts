import type { EntityId } from "./model.js";

export interface IdFactory {
  next(prefix: string): EntityId;
}

export class RandomIdFactory implements IdFactory {
  next(prefix: string): EntityId {
    const randomPart = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;
    return `${prefix}:${randomPart}`;
  }
}

export class SequentialIdFactory implements IdFactory {
  private counter = 0;

  constructor(private readonly namespace = "example") {}

  next(prefix: string): EntityId {
    this.counter += 1;
    return `${this.namespace}:${prefix}:${String(this.counter).padStart(4, "0")}`;
  }
}
