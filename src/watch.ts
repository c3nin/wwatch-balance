import { formatWei } from "./rpc.ts";
import type { Reading } from "./rpc.ts";

export type Poller = () => Promise<Reading>;

export type Direction = "flat" | "up" | "down";

export type WatchEvent = {
  index: number;
  reading: Reading;
  delta: bigint | null;
  direction: Direction;
};

export function classify(previous: bigint | null, next: bigint): Direction {
  if (previous === null || previous === next) return "flat";
  return next > previous ? "up" : "down";
}

export function describeEvent(event: WatchEvent): string {
  const balance = formatWei(event.reading.wei);
  const head = `#${event.index} balance ${balance} ETH`;
  if (event.delta === null) return head;
  if (event.delta === 0n) return `${head} (no change)`;
  const sign = event.delta > 0n ? "+" : "-";
  const abs = event.delta > 0n ? event.delta : -event.delta;
  return `${head} (${sign}${formatWei(abs)} ETH)`;
}

export async function collect(
  poller: Poller,
  count: number,
  gapMs: number,
  sleep: (ms: number) => Promise<void>,
): Promise<WatchEvent[]> {
  const events: WatchEvent[] = [];
  let previous: bigint | null = null;
  for (let index = 1; index <= count; index += 1) {
    if (index > 1 && gapMs > 0) await sleep(gapMs);
    const reading = await poller();
    const delta = previous === null ? null : reading.wei - previous;
    events.push({ index, reading, delta, direction: classify(previous, reading.wei) });
    previous = reading.wei;
  }
  return events;
}
