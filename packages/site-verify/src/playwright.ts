/** The parts of a Playwright `ConsoleMessage` the contract reads. */
export interface ConsoleMessageLike {
  text: () => string;
  type: () => string;
}

export interface PlaywrightPageLike {
  emulateMedia: (options: {
    colorScheme?: "dark" | "light";
    reducedMotion?: "no-preference" | "reduce";
  }) => Promise<void>;
  evaluate: <T>(fn: () => T) => Promise<T>;
  goto: (url: string) => Promise<unknown>;
  locator: (selector: string) => {
    count: () => Promise<number>;
    getAttribute: (name: string) => Promise<string | null>;
  };
  /** Optional, so minimal fakes still work; a Playwright `Page` has both. */
  off?(event: "console", listener: (message: ConsoleMessageLike) => void): unknown;
  off?(event: "pageerror", listener: (error: Error) => void): unknown;
  on?(event: "console", listener: (message: ConsoleMessageLike) => void): unknown;
  on?(event: "pageerror", listener: (error: Error) => void): unknown;
}

export interface AxeViolationLike {
  id: string;
  impact?: string | null;
}

export interface RouteContractReport {
  colorScheme: "dark" | "light";
  /**
   * `console.error` messages and uncaught exceptions while the route loaded and was analyzed: script errors, failed
   * requests, and Content-Security-Policy violations. Empty when the page object cannot listen for events.
   */
  consoleErrors: readonly string[];
  h1Count: number;
  hasHorizontalOverflow: boolean;
  route: string;
  violations: readonly AxeViolationLike[];
}

export interface RunRouteContractInput {
  analyzeAccessibility: (page: PlaywrightPageLike) => Promise<readonly AxeViolationLike[]>;
  colorScheme: "dark" | "light";
  page: PlaywrightPageLike;
  route: string;
}

export async function runRouteContract(input: RunRouteContractInput): Promise<RouteContractReport> {
  const { page } = input;
  const consoleErrors: string[] = [];
  const onConsole = (message: ConsoleMessageLike) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  };
  const onPageError = (error: Error) => {
    consoleErrors.push(`Uncaught ${error.name}: ${error.message}`);
  };
  page.on?.("console", onConsole);
  page.on?.("pageerror", onPageError);

  try {
    await page.emulateMedia({ colorScheme: input.colorScheme, reducedMotion: "reduce" });
    await page.goto(input.route);

    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    );
    const h1Count = await page.locator("h1").count();
    const violations = await input.analyzeAccessibility(page);

    return {
      colorScheme: input.colorScheme,
      consoleErrors,
      h1Count,
      hasHorizontalOverflow,
      route: input.route,
      violations,
    };
  } finally {
    page.off?.("console", onConsole);
    page.off?.("pageerror", onPageError);
  }
}
