import test from "node:test";
import assert from "node:assert/strict";
import { createClient } from "redis";
import { randomUUID } from "node:crypto";
import { rate } from "../lib/crm/guard";
test("real Redis rate, queue and disconnect", async () => {
  const url = process.env.TEST_REDIS_URL;
  if (!url || !["127.0.0.1", "localhost"].includes(new URL(url).hostname))
    throw Error("TEST_REDIS_URL requires disposable Redis on loopback");
  const redis = createClient({ url, socket: { reconnectStrategy: false } });
  await redis.connect();
  const key = randomUUID();
  try {
    for (let i = 0; i < 11; i++)
      assert.equal(await rate(redis, "auth", key, "user"), i < 10);
    await redis.rPush(key, "hello");
    assert.equal(await redis.lPop(key), "hello");
  } finally {
    redis.destroy();
  }
  await assert.rejects(rate(redis, "api", key, "user"));
});
