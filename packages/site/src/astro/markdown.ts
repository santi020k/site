/** The parts of a HAST node the plugin reads; structurally compatible with Sätteri's and unified's node types. */
interface HastNodeLike {
  children?: readonly HastNodeLike[];
  tagName?: string;
  type: string;
  value?: string;
}

interface HastElementLike extends HastNodeLike {
  tagName: string;
  type: "element";
}

/** The visitor context Sätteri passes to hast plugins; only `wrapNode` is used. */
interface SatteriHastContextLike {
  wrapNode(node: HastElementLike, parent: HastElementLike): void;
}

export interface ScrollableTableLabelContext {
  /** Text of the nearest heading above the table, or `undefined` when there is none. */
  heading: string | undefined;
  /** The table's 1-based position in the document. */
  index: number;
  /** The table's 1-based position among the tables under the same heading. */
  indexUnderHeading: number;
}

export interface ScrollableTablesOptions {
  /**
   * Names each scroll region; names must be unique on a page. Default: `"<heading> (table)"`, then
   * `"<heading> (table 2)"` for a second table under the same heading, or `"Table <n>"` with no heading.
   */
  label?: (context: ScrollableTableLabelContext) => string;
}

function createDefaultLabel() {
  // Separate sections can use the same heading text. Count those tables across the whole document.
  const counts = new Map<string, number>();
  return ({ heading, index }: ScrollableTableLabelContext): string => {
    if (!heading) return `Table ${index}`;
    const key = heading.replace(/\s+/gu, " ");
    const count = (counts.get(key) ?? 0) + 1;
    counts.set(key, count);
    return count === 1 ? `${key} (table)` : `${key} (table ${count})`;
  };
}

/**
 * A Sätteri hast plugin definition, for `satteri({ hastPlugins })` from `@astrojs/markdown-satteri`. Its visitor
 * accepts `unknown` so it fits Sätteri's own node and context types without this package depending on them.
 */
export interface ScrollableTablesPlugin {
  element: {
    filter: string[];
    visit(node: unknown, context: unknown): void;
  };
  name: string;
}

function textOf(node: HastNodeLike): string {
  if (node.type === "text") {
    return node.value ?? "";
  }
  return (node.children ?? []).map((child) => textOf(child)).join("");
}

/**
 * Wraps every Markdown table in a labelled, keyboard-focusable scroll region (`div.table-scroll` with
 * `role="region"` and `tabindex="0"`), so wide tables scroll sideways on small screens instead of overflowing the
 * page, and keyboard users can still reach them. Each region is named after the heading above it, which keeps
 * landmark names unique.
 *
 * Pass a factory so every document starts a fresh count:
 * `markdown: { processor: satteri({ hastPlugins: [() => scrollableTables()] }) }`.
 */
export function scrollableTables(options: ScrollableTablesOptions = {}): ScrollableTablesPlugin {
  const label = options.label ?? createDefaultLabel();
  let heading: string | undefined;
  let index = 0;
  let indexUnderHeading = 0;
  return {
    element: {
      filter: ["h1", "h2", "h3", "h4", "h5", "h6", "table"],
      visit(visited, visitContext) {
        const node = visited as HastElementLike;
        const context = visitContext as SatteriHastContextLike;
        if (node.tagName !== "table") {
          heading = textOf(node).trim() || undefined;
          indexUnderHeading = 0;
          return;
        }
        index += 1;
        indexUnderHeading += 1;
        context.wrapNode(node, {
          children: [],
          properties: {
            ariaLabel: label({ heading, index, indexUnderHeading }),
            className: ["table-scroll"],
            role: "region",
            tabIndex: 0,
          },
          tagName: "div",
          type: "element",
        } as HastElementLike);
      },
    },
    name: "santi-scrollable-tables",
  };
}
