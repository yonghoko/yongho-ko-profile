import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

function load(name) {
  const source = readFileSync(new URL(`../data/${name}.ts`, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } });
  const context = { exports: {}, process: { env: {} } };
  vm.runInNewContext(outputText, context);
  return context.exports[name];
}
const wines = load("wines");
test("1993 Carpineto has only its photo, name and planned tasting note", () => {
  const matches = wines.filter(wine => wine.slug === "carpineto-chianti-classico-riserva-1993");
  assert.equal(matches.length, 1);
  const wine = matches[0];
  assert.equal(wine.name, "Carpineto Chianti Classico Riserva 1993");
  assert.equal(wine.oneLine, "시음 예정");
  assert.deepEqual(Object.keys(wine).sort(), ["image", "name", "oneLine", "slug"]);
  assert.ok(existsSync(new URL(`../public${wine.image}`, import.meta.url)));
});
const drinks = load("drinks");
const addedWineSlugs = ["san-marzano-f-negroamaro", "remoissenet-bourgogne-renommee-blanc-2021", "west-wilder-cabernet-sauvignon"];

test("December additions have unique entries, photos and no invented personal reviews", () => {
  for (const slug of addedWineSlugs) {
    const matches = wines.filter(wine => wine.slug === slug);
    assert.equal(matches.length, 1);
    const wine = matches[0];
    assert.ok(existsSync(new URL(`../public${wine.image}`, import.meta.url)));
    assert.ok(wine.aromas.length > 0 && wine.pairings.length > 0 && wine.palate);
    assert.equal(wine.oneLine, slug === "san-marzano-f-negroamaro" ? "가성비 좋은 풀바디 와인" : undefined);
  }
  assert.equal(wines.find(w => w.slug === addedWineSlugs[1]).vintage, 2021);
  for (const slug of [addedWineSlugs[0], addedWineSlugs[2]]) {
    assert.equal(wines.find(w => w.slug === slug).vintage, undefined);
  }
  assert.equal(wines.filter(w => w.slug === "steinmuhle-riesling-feinherb").length, 1);
});

test("Old Smuggler belongs only in Beyond Wine", () => {
  const slug = "old-smuggler-blended-scotch-whisky";
  assert.equal(wines.filter(w => w.slug === slug).length, 0);
  const matches = drinks.filter(d => d.slug === slug);
  assert.equal(matches.length, 1);
  assert.equal(matches[0].category, "위스키");
  assert.ok(existsSync(new URL(`../public${matches[0].image}`, import.meta.url)));
});
