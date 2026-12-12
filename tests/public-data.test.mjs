import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

function loadData(name, basePath = "") {
  const source = readFileSync(new URL(`../data/${name}.ts`, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  });
  const context = { exports: {}, process: { env: { NEXT_PUBLIC_BASE_PATH: basePath } } };
  vm.runInNewContext(outputText, context);
  return JSON.parse(JSON.stringify(context.exports));
}

test("projects contain only public display fields and year-level periods", () => {
  const { projects } = loadData("projects");
  assert.equal(projects.length, 58);
  for (const project of projects) {
    assert.deepEqual(Object.keys(project).sort(), ["no", "stage", "title", "years"]);
    assert.match(project.years, /^\d{4}( ~ \d{4})?$/);
  }
  assert.equal(new Set(projects.map((project) => project.no)).size, 58);
  assert.equal(projects.filter((project) => project.stage.startsWith("박사/")).length, 31);
  assert.equal(projects.filter((project) => project.stage.startsWith("석사/")).length, 18);
  assert.equal(projects.filter((project) => project.stage.startsWith("학사/")).length, 9);
});

test("conference data contains only displayed fields and selection metadata", () => {
  const { conferencePublications } = loadData("conference-publications");
  const allowed = new Set(["date", "title", "authors", "venue", "role", "details", "doi", "selected"]);
  for (const publication of conferencePublications) {
    for (const key of Object.keys(publication)) assert.ok(allowed.has(key), `Unexpected field: ${key}`);
  }
  assert.equal(new Set(conferencePublications.map((item) => item.title)).size, conferencePublications.length);
});

test("Dangin Fays keeps its existing photo and requested price range", () => {
  const { wines } = loadData("wines");
  const wine = wines.find((item) => item.name === "Dangin Fays Brut Luminous");
  assert.ok(wine);
  assert.equal(wine.price, "13-14만원");
  assert.equal(wine.image, "/wines/pf-champagne-brut.jpg");
  assert.equal(wine.producer, undefined);
  assert.equal(wine.body, undefined);
  assert.equal(wine.acidity, undefined);
});

test("every existing wine has three distinct food suggestions", () => {
  const { wines } = loadData("wines");
  const existingWines = wines.filter(wine => wine.slug !== "carpineto-chianti-classico-riserva-1993");
  assert.equal(existingWines.length, 110);
  for (const wine of existingWines) {
    assert.equal(wine.pairings?.length, 3, wine.name);
    assert.equal(new Set(wine.pairings).size, 3, wine.name);
    assert.ok(wine.pairings.every((food) => typeof food === "string" && food.trim()), wine.name);
  }
});

test("new photo entries preserve the requested vintages and personal reviews", () => {
  const { wines } = loadData("wines");
  for (const [slug, vintage, review] of [
    ["slo-down-sexual-chocolate-2021", 2021, "풍부한 향에 그러지 못한 유지력"],
    ["saint-estephe-de-calon-segur-2018", 2018, "내 마음은 늘 깔롱에 있소"],
  ]) {
    const entries = wines.filter(wine => wine.slug === slug);
    assert.equal(entries.length, 1);
    assert.equal(entries[0].vintage, vintage);
    assert.equal(entries[0].oneLine, review);
    assert.ok(readFileSync(new URL(`../public${entries[0].image}`, import.meta.url)).length > 0);
  }
});

test("September additions use the supplied photos without duplicate sake or invented vintage/review", () => {
  const { wines } = loadData("wines");
  const wine = wines.find(item => item.slug === "steinmuhle-riesling-feinherb");
  assert.ok(wine);
  assert.equal(wine.vintage, undefined);
  assert.equal(wine.oneLine, undefined);
  assert.equal(wine.price, "6-7만원");
  assert.ok(readFileSync(new URL(`../public${wine.image}`, import.meta.url)).length > 0);
  const { drinks } = loadData("drinks");
  assert.equal(new Set(drinks.map(item => item.slug)).size, drinks.length);
  const jpgSlugs = new Set(["kubota-junmai-daiginjo", "kubota-senju-junmai-ginjo"]);
  const prefixedDrinks = loadData("drinks", "/yongho-ko-profile").drinks;
  for (const slug of ["kubota-senju-ginjo", ...jpgSlugs]) {
    const extension = jpgSlugs.has(slug) ? "jpg" : "webp";
    const matches = drinks.filter(item => item.slug === slug);
    assert.equal(matches.length, 1);
    assert.equal(matches[0].category, "사케");
    assert.equal(matches[0].image, `/drinks/${slug}.${extension}`);
    assert.ok(readFileSync(new URL(`../public${matches[0].image}`, import.meta.url)).length > 0);
    assert.equal(prefixedDrinks.find(item => item.slug === slug).image, `/yongho-ko-profile/drinks/${slug}.${extension}`);
  }
  const laterJpgSlugs = new Set(["old-smuggler-blended-scotch-whisky", "original-beer-wollong-blanc", "kavalan-solist-ex-bourbon-cask", "original-beer-fedora-kolsch", "morinokura-junmai-daiginjo"]);
  assert.ok(drinks.filter(item => !jpgSlugs.has(item.slug) && !laterJpgSlugs.has(item.slug)).every(item => item.image.endsWith(".webp")));
});

test("December four drinks have unique photos and approved descriptions without strength or sake storage age", () => {
  const { drinks } = loadData("drinks");
  for (const [slug, category] of [["original-beer-wollong-blanc", "맥주"], ["kavalan-solist-ex-bourbon-cask", "위스키"], ["original-beer-fedora-kolsch", "맥주"], ["morinokura-junmai-daiginjo", "사케"]]) {
    const matches = drinks.filter(item => item.slug === slug);
    assert.equal(matches.length, 1);
    const item = matches[0];
    assert.equal(item.category, category);
    assert.equal(item.image, `/drinks/${slug}.jpg`);
    assert.ok(readFileSync(new URL(`../public${item.image}`, import.meta.url)).length > 0);
    assert.ok(!/도수|\d+%|3년|세 해|3-Year/.test(item.description + item.name));
  }
});

test("pairings distinguish white Cabernet, sweet wines, and Chardonnay styles", () => {
  const { wines } = loadData("wines");
  const find = (name) => wines.find((wine) => wine.name === name).pairings;
  assert.ok(find("Radacini Blanc de Cabernet 2020").includes("흰살생선 구이"));
  assert.notDeepEqual(find("Bread & Butter Chardonnay 2020"), find("La Manufacture Chablis 2020"));
  assert.notDeepEqual(find("Thomas Schmitt Kabinett Riesling 2020"), find("Thomas Schmitt Private Collection Riesling Dry 2020"));
  assert.deepEqual(find("Dangin Fays Brut Luminous"), ["해산물 요리", "샐러드", "초밥"]);
});
