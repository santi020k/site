/**
 * Cloudflare `_headers` support (Workers static assets and Pages), for previews and audits that should see the
 * headers production sends. See https://developers.cloudflare.com/workers/static-assets/headers/.
 */

/** One URL pattern block. Blocks with the same pattern are merged, as Cloudflare does. */
export interface HeadersRule {
  /** Lower-case header names removed (`! Name`) before this rule's own headers are set. */
  detach: readonly string[];
  /** 1-based line of the pattern's first block. */
  line: number;
  pattern: string;
  /** Lower-case header names and values; a name repeated in the rule is joined with `, `. */
  set: ReadonlyMap<string, string>;
}

export interface HeadersFileProblem {
  line: number;
  message: string;
}

export interface ParsedHeadersFile {
  /** Lines Cloudflare would reject or ignore. Those lines (or whole rules) are left out of `rules`. */
  problems: readonly HeadersFileProblem[];
  /** In the order Cloudflare evaluates them: UTF-8 byte order of the pattern, not file order. */
  rules: readonly HeadersRule[];
}

const MAX_RULES = 100;
const MAX_LINE_LENGTH = 2000;
const PATTERN_LINE = /^(?:[^\s]+:\/\/|\/)/u;
const PLACEHOLDER = /\*|:[A-Za-z]\w*/gu;

interface DraftRule {
  detach: string[];
  line: number;
  pattern: string;
  set: Map<string, string>;
}

function byteOrder(left: string, right: string): number {
  return Buffer.compare(Buffer.from(left), Buffer.from(right));
}

function escapeRegExp(text: string): string {
  return text.replace(/[.+?^${}()|[\]\\]/gu, "\\$&");
}

/** Path patterns only: absolute `https://host/...` rules target a deployed host, never a local preview. */
function compilePattern(pattern: string): RegExp | string {
  if (!pattern.startsWith("/")) {
    return "applies to a specific host, so a local preview never matches it";
  }
  const names = new Set<string>();
  let source = "";
  let last = 0;
  for (const match of pattern.matchAll(PLACEHOLDER)) {
    const token = match[0];
    const name = token === "*" ? "splat" : token.slice(1);
    if (names.has(name)) {
      return token === "*" ? "A pattern may contain only one splat (*)" : `Placeholder ${token} is used twice`;
    }
    names.add(name);
    source += escapeRegExp(pattern.slice(last, match.index));
    source += token === "*" ? "(?<splat>.*)" : `(?<${name}>[^/]+)`;
    last = match.index + token.length;
  }
  source += escapeRegExp(pattern.slice(last));
  return new RegExp(`^${source}$`, "u");
}

/**
 * Parses a `_headers` file the way Cloudflare does: `#` comments, a URL pattern line, then `Name: value` lines and
 * `! Name` detach lines. Header names are case-insensitive. Problems mirror Cloudflare's own validation and limits
 * (100 rules, 2,000 characters per line).
 */
export function parseHeadersFile(source: string): ParsedHeadersFile {
  const problems: HeadersFileProblem[] = [];
  const drafts = new Map<string, DraftRule>();
  let current: DraftRule | undefined;
  let currentHasLines = false;
  let ruleCount = 0;

  const closeRule = () => {
    if (current && !currentHasLines) {
      problems.push({ line: current.line, message: `No headers specified for ${current.pattern}` });
    }
  };

  const lines = source.split(/\r?\n/u);
  for (const [index, rawLine] of lines.entries()) {
    const lineNumber = index + 1;
    const line = rawLine.trim();
    if (line === "" || line.startsWith("#")) continue;
    if (line.length > MAX_LINE_LENGTH) {
      problems.push({ line: lineNumber, message: `Line is longer than ${MAX_LINE_LENGTH} characters` });
      continue;
    }

    if (PATTERN_LINE.test(line)) {
      closeRule();
      ruleCount += 1;
      if (ruleCount > MAX_RULES) {
        problems.push({ line: lineNumber, message: `More than ${MAX_RULES} rules; Cloudflare ignores the rest` });
        current = undefined;
        break;
      }
      current = drafts.get(line) ?? { detach: [], line: lineNumber, pattern: line, set: new Map() };
      drafts.set(line, current);
      currentHasLines = false;
      continue;
    }

    if (!current) {
      problems.push({ line: lineNumber, message: "Expected a URL pattern starting with / before any header" });
      continue;
    }

    if (!line.includes(":")) {
      if (line.startsWith("! ")) {
        current.detach.push(line.slice(2).trim().toLowerCase());
        currentHasLines = true;
      } else {
        problems.push({ line: lineNumber, message: "Expected `Name: value` or `! Name`" });
      }
      continue;
    }

    const separator = line.indexOf(":");
    const name = line.slice(0, separator).trim().toLowerCase();
    const value = line.slice(separator + 1).trim();
    if (name === "" || /\s/u.test(name)) {
      problems.push({ line: lineNumber, message: "Header name is empty or contains spaces" });
      continue;
    }
    if (value === "") {
      problems.push({ line: lineNumber, message: `No value for header ${name}` });
      continue;
    }
    const existing = current.set.get(name);
    current.set.set(name, existing === undefined ? value : `${existing}, ${value}`);
    currentHasLines = true;
  }
  closeRule();

  const rules: HeadersRule[] = [];
  for (const draft of drafts.values()) {
    if (draft.set.size === 0 && draft.detach.length === 0) continue;
    // Host-specific rules are valid on Cloudflare and kept; only path patterns can have syntax errors.
    const compiled = compilePattern(draft.pattern);
    if (typeof compiled === "string" && draft.pattern.startsWith("/")) {
      problems.push({ line: draft.line, message: compiled });
      continue;
    }
    rules.push(draft);
  }
  rules.sort((left, right) => byteOrder(left.pattern, right.pattern));
  problems.sort((left, right) => left.line - right.line);
  return { problems, rules };
}

const compiledPatterns = new Map<string, RegExp | string>();

function matcherFor(pattern: string): RegExp | undefined {
  let compiled = compiledPatterns.get(pattern);
  if (compiled === undefined) {
    compiled = compilePattern(pattern);
    compiledPatterns.set(pattern, compiled);
  }
  return typeof compiled === "string" ? undefined : compiled;
}

/**
 * Returns the headers a request for `pathname` gets: `defaults` (what the host sends anyway), then every matching
 * rule in evaluation order. A rule's detaches run before its sets; the first rule to set a header replaces the
 * default, and later rules append with `, `. `:splat` and `:placeholder` references in values are filled in.
 * Host-specific rules (`https://host/...`) never match.
 */
export function resolveHeaders(
  file: ParsedHeadersFile | readonly HeadersRule[],
  pathname: string,
  defaults?: HeadersInit,
): Headers {
  const headers = new Headers(defaults);
  const rules = "rules" in file ? file.rules : file;
  const setByRules = new Set<string>();
  for (const rule of rules) {
    const match = matcherFor(rule.pattern)?.exec(pathname);
    if (!match) continue;
    const groups = match.groups ?? {};
    for (const name of rule.detach) {
      headers.delete(name);
    }
    for (const [name, rawValue] of rule.set) {
      const value = rawValue.replace(/:([A-Za-z]\w*)/gu, (whole, key: string) => groups[key] ?? whole);
      if (setByRules.has(name)) {
        headers.append(name, value);
      } else {
        headers.set(name, value);
        setByRules.add(name);
      }
    }
  }
  return headers;
}
