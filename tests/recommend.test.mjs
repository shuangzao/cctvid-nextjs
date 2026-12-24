import test from "node:test";
import assert from "node:assert";
import data from "../data/cameras.json" with { type: "json" };
test("seluruh data existing dipakai", () => {
  assert.equal(data.length, 2316);
  assert.equal(data.filter((c) => c.audio).length, 140);
  assert.equal(new Set(data.map((c) => c.id)).size, 2316);
  assert.ok(data.every((c) => c.lat != null && c.lng != null && c.provinsi));
});
