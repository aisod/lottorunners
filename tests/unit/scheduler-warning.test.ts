import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { SchedulerWarning } from "@/components/scheduler-warning";

it("warns when scheduled product maintenance is missing or stale", () => {
  expect(renderToStaticMarkup(createElement(SchedulerWarning, { status: "missing" }))).toContain(
    "not configured",
  );
  expect(renderToStaticMarkup(createElement(SchedulerWarning, { status: "stale" }))).toContain(
    "not run recently",
  );
  expect(renderToStaticMarkup(createElement(SchedulerWarning, { status: "healthy" }))).toBe("");
});
