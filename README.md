# wwatch-balance

Poll a stub JSON-RPC endpoint for a single address and print balance deltas as they land.
Built for local devnets where a cheap "did anything move" signal beats running an indexer.

## Quick start

```
node --experimental-strip-types src/cli.ts 0xabc... --rpc http://localhost:8545 --interval 2000 --count 5
```

```
#1 balance 1.500000 ETH
#2 balance 1.250000 ETH (-0.250000 ETH)
#3 balance 1.250000 ETH (no change)
```

## Behaviour

- `--interval` is the gap between polls in milliseconds, default 2000, floor 250.
- `--count` caps the number of polls, default 10; `0` runs until you interrupt it.
- Deltas are signed wei arithmetic rendered in ETH with six decimals.
- `--json` prints one object per poll instead of the text line.
- The first reading is always flat; there is nothing to diff against yet.
- RPC calls go through `fetch` with `content-type: application/json`.

## Edge cases

- Upstream `error` objects abort the run with exit code 2 and the message on stderr.
- Non-hex `result` payloads are rejected instead of being coerced to zero.
- Addresses must be 20 bytes of hex; EIP-55 checksums are not enforced.
- HTTP status codes other than 2xx are treated as transport failures.

## Exit codes

- `0` the requested number of polls completed.
- `2` bad flags, bad address, or an rpc failure.

## Caveats

- No retry or backoff, so a flaky endpoint kills the watch.
- Only `latest` is queried, so reorgs are invisible.
- Balance changes between two polls collapse into a single delta.

## Tests

```
node --experimental-strip-types --test tests/
```

The suite stubs the transport, so it never touches a live node.
