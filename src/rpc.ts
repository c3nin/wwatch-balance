export type Transport = (url: string, body: string) => Promise<string>;

export type Reading = {
  wei: bigint;
  tag: string;
};

export type JsonRpcRequest = {
  jsonrpc: "2.0";
  id: number;
  method: string;
  params: unknown[];
};

const ADDRESS_RE = /^0x[0-9a-fA-F]{40}$/;
const QUANTITY_RE = /^0x[0-9a-fA-F]{1,64}$/;

export function isAddress(value: string): boolean {
  return ADDRESS_RE.test(value);
}

export function buildRequest(id: number, address: string): JsonRpcRequest {
  return {
    jsonrpc: "2.0",
    id,
    method: "eth_getBalance",
    params: [address, "latest"],
  };
}

export function decodeQuantity(value: unknown): bigint {
  if (typeof value !== "string" || !QUANTITY_RE.test(value)) {
    throw new Error(`not a hex quantity: ${String(value)}`);
  }
  return BigInt(value);
}

export function decodeResponse(payload: string): Reading {
  let parsed: unknown;
  try {
    parsed = JSON.parse(payload);
  } catch {
    throw new Error("rpc returned non-json payload");
  }
  if (typeof parsed !== "object" || parsed === null) {
    throw new Error("rpc payload is not an object");
  }
  const record = parsed as Record<string, unknown>;
  const error = record["error"];
  if (typeof error === "object" && error !== null) {
    const message = (error as Record<string, unknown>)["message"];
    throw new Error(`rpc error: ${typeof message === "string" ? message : "unknown"}`);
  }
  return { wei: decodeQuantity(record["result"]), tag: "latest" };
}

export function formatWei(wei: bigint, decimals = 6): string {
  const negative = wei < 0n;
  const abs = negative ? -wei : wei;
  const base = 10n ** 18n;
  const whole = abs / base;
  const fraction = abs % base;
  const digits = fraction.toString().padStart(18, "0").slice(0, decimals);
  const sign = negative ? "-" : "";
  return decimals > 0 ? `${sign}${whole}.${digits}` : `${sign}${whole}`;
}

export async function fetchReading(
  transport: Transport,
  url: string,
  address: string,
  id: number,
): Promise<Reading> {
  const body = JSON.stringify(buildRequest(id, address));
  const payload = await transport(url, body);
  return decodeResponse(payload);
}
