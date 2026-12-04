import test from "node:test";
import assert from "node:assert/strict";

type Order = Readonly<{
  sku: string;
  grams: number;
}>;

type Receipt = Readonly<{ id: string }>;
class ResponseLost extends Error {}
class KeyConflict extends Error {}

const order: Order = { sku: "MOZZ", grams: 12000 };
const key = "restaurant-17:reorder-42";

class UnsafeSupplier {
  orders: Order[] = [];
  requests = 0;
  dropNext = true;

  async place(body: Order): Promise<Receipt> {
    this.requests++;
    this.orders.push({ ...body });
    const receipt = { id: `PO-${this.orders.length}` };
    if (this.dropNext) {
      this.dropNext = false;
      throw new ResponseLost("response lost");
    }
    return receipt;
  }
}

async function retryOnce<T>(send: () => Promise<T>): Promise<T> {
  try {
    return await send();
  } catch (error) {
    if (!(error instanceof ResponseLost)) throw error;
    return await send();
  }
}

test("unsafe retry creates two orders", async () => {
  const supplier = new UnsafeSupplier();
  const receipt = await retryOnce(() => supplier.place(order));
  assert.equal(receipt.id, "PO-2");
  assert.equal(supplier.requests, 2);
  assert.equal(supplier.orders.length, 2);
});

class IdempotentSupplier {
  private orders = new Map<string, {
    body: Order;
    receipt: Receipt;
  }>();
  requests = 0;
  dropNext = true;

  get committedCount() { return this.orders.size; }

  async place(intentKey: string, body: Order): Promise<Receipt> {
    this.requests++;
    const previous = this.orders.get(intentKey);
    if (previous) {
      if (previous.body.sku !== body.sku ||
          previous.body.grams !== body.grams) {
        throw new KeyConflict("key used for another payload");
      }
      return { ...previous.receipt };
    }
    const receipt = { id: `PO-${this.orders.size + 1}` };
    this.orders.set(intentKey, { body: { ...body }, receipt });
    if (this.dropNext) {
      this.dropNext = false;
      throw new ResponseLost("response lost");
    }
    return { ...receipt };
  }
}

test("same intent survives a lost response", async () => {
  const supplier = new IdempotentSupplier();
  const receipt = await retryOnce(() => supplier.place(key, order));
  assert.equal(receipt.id, "PO-1");
  assert.equal(supplier.requests, 2);
  assert.equal(supplier.committedCount, 1);
});

test("reusing a key with changed quantity is rejected", async () => {
  const supplier = new IdempotentSupplier();
  supplier.dropNext = false;
  await supplier.place(key, order);
  await assert.rejects(
    retryOnce(() => supplier.place(key, { ...order, grams: 18000 })),
    KeyConflict
  );
  assert.equal(supplier.requests, 2);
  assert.equal(supplier.committedCount, 1);
});

test("two distinct intents can have identical payloads", async () => {
  const supplier = new IdempotentSupplier();
  supplier.dropNext = false;
  const first = await supplier.place(key, order);
  const second = await supplier.place("restaurant-17:reorder-43", order);
  assert.notEqual(first.id, second.id);
  assert.equal(supplier.committedCount, 2);
});

test("a new key per attempt defeats deduplication", async () => {
  const supplier = new IdempotentSupplier();
  let attempt = 0;
  await retryOnce(() => supplier.place(`${key}:${++attempt}`, order));
  assert.equal(supplier.committedCount, 2);
});

test("concurrent replays return the original receipt", async () => {
  const supplier = new IdempotentSupplier();
  supplier.dropNext = false;
  const receipts = await Promise.all([
    supplier.place(key, order),
    supplier.place(key, order)
  ]);
  assert.deepEqual(receipts[0], receipts[1]);
  assert.equal(supplier.requests, 2);
  assert.equal(supplier.committedCount, 1);
});
