import assert from "node:assert/strict";
import test from "node:test";
import {
  firstParam,
  makeContentPageHref,
  parseContentPage,
  parseContentPageSize,
  parseContentSort,
} from "../src/lib/content-query";

test("page and page-size inputs are bounded to valid pagination defaults", () => {
  assert.equal(parseContentPage("3"), 3);
  assert.equal(parseContentPage("0"), 1);
  assert.equal(parseContentPage("-4"), 1);
  assert.equal(parseContentPageSize("12"), 12);
  assert.equal(parseContentPageSize("48"), 48);
  assert.equal(parseContentPageSize("5000"), 24);
  assert.equal(parseContentPageSize("24junk"), 24);
});

test("sort options only allow supported deterministic orderings", () => {
  assert.equal(parseContentSort("az"), "az");
  assert.equal(parseContentSort("popular"), "updated");
  assert.equal(parseContentSort(undefined), "updated");
});

test("pagination links preserve filters and set the target page", () => {
  const url = new URL(makeContentPageHref(4, {
    q: "story a",
    type: "MANGA",
    genre: "Mystery",
    sort: "az",
    pageSize: "48",
    status: "",
  }), "https://junai.test");
  assert.equal(url.searchParams.get("q"), "story a");
  assert.equal(url.searchParams.get("type"), "MANGA");
  assert.equal(url.searchParams.get("genre"), "Mystery");
  assert.equal(url.searchParams.get("sort"), "az");
  assert.equal(url.searchParams.get("pageSize"), "48");
  assert.equal(url.searchParams.get("page"), "4");
  assert.equal(url.searchParams.has("status"), false);
});

test("repeated query parameters use one trimmed value", () => {
  assert.equal(firstParam(["  manga  ", "anime"]), "manga");
  assert.equal(firstParam(undefined), "");
});
