import type { TechnicalIssueListState } from "@/domains/coordination/shared/technical-issue-list";

export function technicalCaseSearch(input: Record<string, string | string[] | undefined>) {
  const first = (value: string | string[] | undefined) => Array.isArray(value) ? value[0] : value;
  const legacy = first(input.view);
  const requested = first(input.scope) || ({ IN_PROGRESS: "PROCESSING", INSPECT: "INSPECT", READY: "INSPECT", DONE: "DONE" } as Record<string, string>)[legacy || ""];
  const scope = requested === "INSPECT" || requested === "PROCESSING" || requested === "DONE" ? requested : "ALL";
  const sort = first(input.sort), attention = first(input.attention), page = Number(first(input.page));
  return {
    q: (first(input.q) || "").trim().slice(0, 150),
    state: {
      scope,
      sort: sort === "DUE" || sort === "UPDATED" ? sort : "PRIORITY",
      attention: attention === "OVERDUE" || attention === "URGENT" ? attention : "ALL",
      page: Number.isSafeInteger(page) && page > 0 ? Math.min(page, 10000) : 1,
    } as TechnicalIssueListState,
    doneRange: first(input.doneRange) === "ALL" ? "ALL" as const : first(input.doneRange) === "30D" ? "30D" as const : "14D" as const,
  };
}
