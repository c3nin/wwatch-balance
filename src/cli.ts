import { pathToFileURL } from "node:url";

import { fetchReading, isAddress, type Transport } from "./rpc.ts";
import { collect, describeEvent } from "./watch.ts";

export type Options = {
  address: string;
  rpc: string;
  intervalMs: number;
  count: number;
  json: boolean;
};

const DEFAULT_RPC = "http://localhost:8545";
const DEFAULT_INTERVAL = 2000;
const DEFAULT_COUNT = 10;
const MIN_INTERVAL = 250;

export function usage(): string {
  return [
    "usage: wwatch <address> [--rpc <url>] [--interval <ms>] [--count <n>] [--json]",
    "",
    "  <address>        20-byte hex address to watch",
    "  --rpc <url>      json-rpc endpoint (default http://localhost:8545)",
    "  --interval <ms>  gap between polls in milliseconds, floor 250 (default 2000)",
    "  --count <n>      number of polls, 0 runs until interrupted (default 10)",
    "  --json           print one json object per poll",
  ].join("\n");
}

export function parseArgs(argv: string[]): Options {
  const options: Options = {
    address: "",
    rpc: DEFAULT_RPC,
    intervalMs: DEFAULT_INTERVAL,
    count: DEFAULT_COUNT,
    json: false,
  };
  const rest: string[] = [];
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (token === "--json") {
      options.json = true;
    } else if (token === "--rpc" || token === "--interval" || token === "--count") {
      const value = argv[index + 1];
      if (value === undefined) throw new Error(`${token} needs a value`);
      index += 1;
      if (token === "--rpc") options.rpc = value;
      if (token === "--interval") options.intervalMs = Math.max(MIN_INTERVAL, Number(value));
      if (token === "--count") options.count = Math.max(0, Math.trunc(Number(value)));
    } else if (token.startsWith("--")) {
      throw new Error(`unknown flag ${token}`);
    } else {
      rest.push(token);
    }
  }
  if (rest.length !== 1) throw new Error("exactly one address is required");
  if (!isAddress(rest[0])) throw new Error(`bad address ${rest[0]}`);
  options.address = rest[0];
  return options;
}

export function makeTransport(): Transport {
  return async (url, body) => {
    const response = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
    });
    if (!response.ok) throw new Error(`http ${response.status} from ${url}`);
    return response.text();
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function main(
  argv: string[],
  transport: Transport,
  pause: (ms: number) => Promise<void> = sleep,
): Promise<number> {
  let options: Options;
  try {
    options = parseArgs(argv);
  } catch (error) {
    process.stderr.write(`${(error as Error).message}\n${usage()}\n`);
    return 2;
  }
  const polls = options.count === 0 ? Number.POSITIVE_INFINITY : options.count;
  const events = await collect(
    () => fetchReading(transport, options.rpc, options.address, 1),
    polls,
    options.intervalMs,
    pause,
  );
  for (const event of events) {
    if (options.json) {
      const line = JSON.stringify({
        index: event.index,
        wei: event.reading.wei.toString(),
        delta: event.delta === null ? null : event.delta.toString(),
        direction: event.direction,
      });
      process.stdout.write(`${line}\n`);
    } else {
      process.stdout.write(`${describeEvent(event)}\n`);
    }
  }
  return 0;
}

const entry = process.argv[1];
if (entry !== undefined && import.meta.url === pathToFileURL(entry).href) {
  main(process.argv.slice(2), makeTransport())
    .then((code) => {
      process.exitCode = code;
    })
    .catch((error: unknown) => {
      process.stderr.write(`${(error as Error).message}\n`);
      process.exitCode = 2;
    });
}
