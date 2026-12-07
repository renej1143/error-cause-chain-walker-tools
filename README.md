# error-cause-chain-walker-tools

Walk the ES2022 `cause` chain of an error and get back an ordered array of
plain snapshots, or a single formatted string for logging.

```js
import { walkErrorCauseChain, formatCauseChain } from 'error-cause-chain-walker-tools';

const root = new Error('connection refused');
const wrapped = new Error('could not save user', { cause: root });

walkErrorCauseChain(wrapped);
// [
//   { depth: 0, name: 'Error', message: 'could not save user', stack: '...', cyclic: false },
//   { depth: 1, name: 'Error', message: 'connection refused', stack: '...', cyclic: false },
// ]

formatCauseChain(wrapped);
// Error: could not save user
//   Error: could not save user
//       at ...
// Caused by: Error: connection refused
//   Error: connection refused
//       at ...
```

## Why this exists

When an error is rethrown with `{ cause }`, the original context lives on a
nested object that most loggers and error reporters do not traverse. The
usual fix is to reach into `err.cause` by hand, which breaks the moment a
chain is three deep or a cause is not an `Error` at all.

This library walks the chain once and returns plain data. The trade-off is
that the result is a snapshot: it copies `name`, `message`, and `stack` as
strings and drops the live objects. That keeps the report cheap to store
and safe to serialize, at the cost of losing any custom properties the
original error objects carried. If you need those, keep the original error
and use this only for reporting.

## Edge case to know about

A cause chain can contain a cycle if an error is reused or a `cause` is
assigned after construction. `walkErrorCauseChain` detects the first
repeated object, marks that link with `cyclic: true`, and stops. The chain
is never walked more than 100 links deep even without a cycle.

## API

### `walkErrorCauseChain(error)`

Returns an array of `{ depth, name, message, stack, cyclic }` objects. The
top-level error is at depth 0. Non-object causes (strings, numbers) and
plain objects are still represented; a missing `name` becomes `'Error'` and
a missing `message` becomes `''`.

### `formatCauseChain(error)`

Returns a string. The first link is printed as `Name: message`; later links
are prefixed with `Caused by: `. Stack traces, when present, are appended
indented by two spaces. A cyclic link is annotated with `(cycle detected)`.
