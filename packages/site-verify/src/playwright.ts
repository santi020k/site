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
}

export interface AxeViolationLike {
  id: string;
  impact?: string | null;
}

export interface RouteContractReport {
  colorScheme: "dark" | "light";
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
  await input.page.emulateMedia({ colorScheme: input.colorScheme, reducedMotion: "reduce" });
  await input.page.goto(input.route);

  const hasHorizontalOverflow = await input.page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
  );
  const h1Count = await input.page.locator("h1").count();
  const violations = await input.analyzeAccessibility(input.page);

  return {
    colorScheme: input.colorScheme,
    h1Count,
    hasHorizontalOverflow,
    route: input.route,
    violations,
  };
}
