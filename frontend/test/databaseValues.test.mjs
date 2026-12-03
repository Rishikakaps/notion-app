import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const src = await readFile(
  new URL("../src/utils/databaseValues.js", import.meta.url),
  "utf8",
);
const { aggregateRows, groupRows, prettyValue, parseDay, safeLink } =
  await import(
    "data:text/javascript;base64," + Buffer.from(src).toString("base64")
  );
globalThis.window = { location: { origin: "http://localhost:3000" } };
test("charts exclude missing numeric cells from average, retaining zero and negatives", () => {
  const properties = [
    { id: "group", type: "text" },
    { id: "value", type: "number" },
  ];
  const rows = [0, null, undefined, "", 6, -3].map((value) => ({
    cells: { group: "A", value },
  }));
  assert.equal(
    aggregateRows(rows, properties, {
      groupBy: "group",
      valueProperty: "value",
      aggregation: "average",
    })[0].amount,
    1,
  );
  assert.equal(
    aggregateRows(rows, properties, {
      groupBy: "group",
      aggregation: "count",
    })[0].amount,
    6,
  );
});
test("multi-value groups include each membership and keep unassigned rows", () => {
  const p = {
    id: "tags",
    config: { options: [{ id: "a", name: "Alpha" }, "b"] },
  };
  const rows = [
    { id: "1", cells: { tags: ["a", "b"] } },
    { id: "2", cells: { tags: [] } },
  ];
  const groups = groupRows(rows, p);
  assert.deepEqual(
    groups.map((g) => [g.value, g.rows.map((r) => r.id)]),
    [
      ["a", ["1"]],
      ["b", ["1"]],
      ["", ["2"]],
    ],
  );
});
test("display retains zero and false; date ranges parse safely", () => {
  assert.equal(prettyValue(0, { type: "number" }), "0");
  assert.equal(prettyValue(false, { type: "checkbox" }), "No");
  assert.equal(
    prettyValue({ start: "2026-10-31", end: "2026-11-02" }, { type: "date" }),
    "2026-10-31 → 2026-11-02",
  );
  assert.ok(parseDay("2026-10-31"));
  assert.equal(parseDay("invalid"), null);
});
test("links reject unsafe protocols and absent targets", () => {
  for (const url of [
    undefined,
    null,
    "",
    "javascript:alert(1)",
    "data:text/html,x",
  ])
    assert.equal(safeLink(url), null);
  assert.equal(safeLink("/pages/item"), "http://localhost:3000/pages/item");
});
