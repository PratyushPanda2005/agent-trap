import test from "node:test";
import assert from "node:assert/strict";
import { simulate, seed } from "../src/demo.ts";
test("default scenario decisions", () =>
  assert.deepEqual(
    [0, 1, 2, 3, 4].map((i) => simulate(i, 1, 0).decision),
    ["Blocked", "Blocked", "Blocked", "Review", "Allowed"],
  ));
test("review boundary is inclusive", () => {
  assert.equal(simulate(3, 1, 0, 68).decision, "Review");
  assert.equal(simulate(3, 1, 0, 69).decision, "Allowed");
});
test("unique fixture identifiers", () =>
  assert.equal(new Set(seed().map((e) => e.id)).size, seed().length));
