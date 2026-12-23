import test from "node:test";
import assert from "node:assert";
import data from "../data/cameras.json" with { type: "json" };
test("seluruh data existing dipakai", () => {
  assert.equal(data.length, 1890);
  assert.equal(data.filter((c) => c.audio).length, 113);
  assert.equal(new Set(data.map((c) => c.id)).size, 1890);
  assert.ok(data.every((c) => c.lat != null && c.lng != null && c.provinsi));
});
