import test from "node:test";
import assert from "node:assert/strict";

import { buildRequest, decodeQuantity, decodeResponse, formatWei, isAddress } from "../src/rpc.ts";
import { classify, collect, describeEvent } from "../src/watch.ts";
import { parseArgs } from "../src/cli.ts";

test("isAddress accepts 20 byte hex", () => {
  assert.equal(isAddress("0x" + "ab".repeat(20)), true);
  assert.equal(isAddress("0xabc"), false);
  assert.equal(isAddress("ab".repeat(20)), false);
});

test("buildRequest targets eth_getBalance on latest", () => {
  const address = "0x" + "11".repeat(20);
  const request = buildRequest(7, address);
  assert.equal(request.method, "eth_getBalance");
  assert.deepEqual(request.params, [address, "latest"]);
  assert.equal(request.id, 7);
});

test("decodeQuantity reads hex only", () => {
  assert.equal(decodeQuantity("0x0"), 0n);
  assert.equal(decodeQuantity("0xde0b6b3a7640000"), 10n ** 18n);
  assert.throws(() => decodeQuantity("1500000"), /not a hex quantity/);
  assert.throws(() => decodeQuantity(12), /not a hex quantity/);
});

test("decodeResponse surfaces rpc errors", () => {
  const good = decodeResponse('{"jsonrpc":"2.0","id":1,"result":"0x1"}');
  assert.equal(good.wei, 1n);
  assert.throws(() => decodeResponse('{"error":{"message":"boom"}}'), /rpc error: boom/);
  assert.throws(() => decodeResponse("not json"), /non-json payload/);
});

test("formatWei renders six decimals", () => {
  assert.equal(formatWei(1_500_000_000_000_000_000n), "1.500000");
  assert.equal(formatWei(0n), "0.000000");
  assert.equal(formatWei(-250_000_000_000_000_000n), "-0.250000");
});

test("classify compares against the previous reading", () => {
  assert.equal(classify(null, 5n), "flat");
  assert.equal(classify(5n, 5n), "flat");
  assert.equal(classify(5n, 6n), "up");
  assert.equal(classify(5n, 4n), "down");
});

test("collect diffs consecutive polls", async () => {
  const readings = [100n, 250n, 250n];
  let cursor = 0;
  const poller = async () => ({ wei: readings[cursor++], tag: "latest" });
  const events = await collect(poller, 3, 0, async () => {});
  assert.equal(events.length, 3);
  assert.equal(events[0].delta, null);
  assert.equal(events[1].delta, 150n);
  assert.equal(events[2].direction, "flat");
});

test("describeEvent marks deltas and stalls", () => {
  const first = describeEvent({
    index: 1,
    reading: { wei: 10n ** 18n, tag: "latest" },
    delta: null,
    direction: "flat",
  });
  assert.equal(first, "#1 balance 1.000000 ETH");
  const stall = describeEvent({
    index: 2,
    reading: { wei: 10n ** 18n, tag: "latest" },
    delta: 0n,
    direction: "flat",
  });
  assert.match(stall, /no change/);
  const drop = describeEvent({
    index: 3,
    reading: { wei: 10n ** 18n, tag: "latest" },
    delta: -250_000_000_000_000_000n,
    direction: "down",
  });
  assert.match(drop, /-0.250000 ETH/);
});

test("parseArgs fills defaults and clamps the interval", () => {
  const address = "0x" + "22".repeat(20);
  const defaults = parseArgs([address]);
  assert.equal(defaults.rpc, "http://localhost:8545");
  assert.equal(defaults.intervalMs, 2000);
  assert.equal(defaults.count, 10);
  const clamped = parseArgs([address, "--interval", "10", "--count", "3"]);
  assert.equal(clamped.intervalMs, 250);
  assert.equal(clamped.count, 3);
  assert.throws(() => parseArgs([]), /exactly one address/);
  assert.throws(() => parseArgs([address, "--bogus"]), /unknown flag/);
});

test("parseArgs reads the json flag", () => {
  const address = "0x" + "33".repeat(20);
  const options = parseArgs([address, "--json", "--rpc", "http://127.0.0.1:9000"]);
  assert.equal(options.json, true);
  assert.equal(options.rpc, "http://127.0.0.1:9000");
});

test("parseArgs keeps count zero as unbounded", () => {
  const address = "0x" + "44".repeat(20);
  assert.equal(parseArgs([address, "--count", "0"]).count, 0);
});
