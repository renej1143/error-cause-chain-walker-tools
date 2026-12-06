/**
 * Walks the ES2022 `cause` chain of an Error and collects a flat, ordered
 * snapshot of each link. The top-level error comes first and each nested
 * cause follows in the order it was attached.
 *
 * We snapshot `name`, `message`, and `stack` as strings because callers
 * usually want to log or serialize the chain, and holding references to
 * live Error objects would keep their stacks (and any closures they
 * captured) alive for as long as the report is retained.
 *
 * A cycle in the `cause` chain is possible when code deliberately reuses
 * an error object or when a cause is set after construction. We stop at the
 * first repeated object and mark the entry rather than looping forever.
 */
const MAX_DEPTH = 100;

function isObject(value) {
  return value !== null && (typeof value === 'object' || typeof value === 'function');
}

function readStringProperty(value, key) {
  if (!isObject(value)) return undefined;
  const raw = value[key];
  return typeof raw === 'string' ? raw : undefined;
}

function hasOwnCause(value) {
  return isObject(value) && 'cause' in value;
}

/**
 * @typedef {Object} CauseLink
 * @property {number} depth Zero-based position in the chain.
 * @property {string} name Error name, defaulting to 'Error' when absent.
 * @property {string} message Error message, defaulting to '' when absent.
 * @property {string|undefined} stack Stack trace when the value provided one.
 * @property {boolean} cyclic True when this link repeats an earlier object.
 */

/**
 * Collect the cause chain of an error-like value.
 *
 * Accepts any value. Non-object values and values without a `cause`
 * property produce a single link so callers can use the result uniformly.
 *
 * @param {unknown} error
 * @returns {CauseLink[]}
 */
export function walkErrorCauseChain(error) {
  const links = [];
  const seen = new Set();
  let current = error;
  let depth = 0;

  while (depth < MAX_DEPTH) {
    const cyclic = isObject(current) && seen.has(current);
    if (isObject(current)) seen.add(current);

    links.push({
      depth,
      name: readStringProperty(current, 'name') ?? 'Error',
      message: readStringProperty(current, 'message') ?? '',
      stack: readStringProperty(current, 'stack'),
      cyclic,
    });

    if (cyclic || !hasOwnCause(current)) break;

    current = current.cause;
    depth += 1;
  }

  return links;
}

/**
 * Render a chain as a single string suitable for logging.
 *
 * The format is deliberately simple and stable:
 *   Name: message
 *   Caused by: Name: message
 *   ...
 * Stack traces are appended indented under their own link when present.
 *
 * @param {unknown} error
 * @returns {string}
 */
export function formatCauseChain(error) {
  const links = walkErrorCauseChain(error);
  const lines = [];

  for (let i = 0; i < links.length; i += 1) {
    const link = links[i];
    const prefix = i === 0 ? '' : 'Caused by: ';
    const suffix = link.cyclic ? ' (cycle detected)' : '';
    lines.push(`${prefix}${link.name}: ${link.message}${suffix}`);

    if (link.stack) {
      for (const stackLine of link.stack.split('\n')) {
        lines.push(`  ${stackLine}`);
      }
    }
  }

  return lines.join('\n');
}
