import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const root = fileURLToPath(new URL("../", import.meta.url));
const nativeRequire = createRequire(import.meta.url);

// Render the actual page components without a Next server. Only the framework's
// routing wrapper is substituted; publication and drink data remain the real data.
function loadModule(relativePath, suffix = "") {
  const filename = path.resolve(root, relativePath);
  const source = readFileSync(filename, "utf8") + suffix;
  const compiledModule = { exports: {} };
  const localRequire = (specifier) => {
    if (specifier === "next/link") return { __esModule: true, default: function Link({ children, ...props }) { return React.createElement("a", props, children); } };
    if (specifier === "next/navigation") return { usePathname: () => "/cv" };
    if (specifier.startsWith(".")) {
      const base = path.resolve(path.dirname(filename), specifier);
      const resolved = [base, `${base}.tsx`, `${base}.ts`].find(candidate => existsSync(candidate));
      assert.ok(resolved, `Cannot resolve ${specifier} from ${filename}`);
      return loadModule(path.relative(root, resolved));
    }
    return nativeRequire(specifier);
  };
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  });
  vm.runInNewContext(outputText, { module: compiledModule, exports: compiledModule.exports, require: localRequire, process: { env: {} }, console }, { filename });
  return compiledModule.exports;
}

function escapeText(text) {
  return renderToStaticMarkup(React.createElement("span", null, String(text))).replace(/^<span>|<\/span>$/g, "");
}

test("lead-author totals include first and corresponding authors without double counting", () => {
  const { journals } = loadModule("app/cv/publication-data.ts");
  const { countLeadPublications, isLeadAuthor } = loadModule("app/cv/publication-stats.ts");
  assert.equal(journals.length, 18);
  assert.equal(countLeadPublications(journals), 9);
  assert.equal(journals.filter(item => item.role === "First Author").length, 8);
  assert.equal(journals.filter(item => item.role === "Corresponding Author").length, 1);
  assert.equal(isLeadAuthor({ role: "First Author & Corresponding Author" }), true);
  assert.equal(isLeadAuthor({ role: "Co-author" }), false);
  assert.equal(countLeadPublications([
    { href: "same-doi", role: "First Author" }, { href: "same-doi", role: "Corresponding Author" },
  ]), 1);
  const CV = loadModule("app/cv/page.tsx").default;
  const html = renderToStaticMarkup(React.createElement(CV));
  assert.ok(html.includes("주저자 9편"));
  assert.ok(html.includes("주저자 <b>9</b>"));
  assert.ok(html.includes("Corresponding Author"));
});

test("home preserves B timeline, contacts, research references and all seven 2026 projects", () => {
  const Home = loadModule("app/page.tsx").default;
  const html = renderToStaticMarkup(React.createElement(Home));
  assert.ok(html.includes("주저자 논문 9편 중 주요 연구 4편을 소개합니다."));
  assert.ok(!html.includes("SCI 저널 논문 17편 가운데 제1저자 논문 4편."));
  const timeline = html.match(/<ol class="path">([\s\S]*?)<\/ol>/)?.[1];
  assert.ok(timeline);
  assert.ok(timeline.includes("<time>2020–2023</time>"));
  assert.equal((timeline.match(/<li[ >]/g) || []).length, 7);
  for (const text of ["국직CERT", "학사", "석사", "2017–2018", "제주국제자유도시개발센터", "국민대학교 사이버보안학과", "국민대학교 선임연구원"]) assert.ok(timeline.includes(text));
  for (const href of ["mailto:koyh0911@gmail.com", "https://github.com/yonghoko/ProVerif"]) assert.ok(html.includes(`href="${href}"`));
  const currentProjects = loadModule("data/projects.ts").projects.filter(item => {
    const [start, end = start] = item.years.split(" ~ ").map(Number);
    return start <= 2026 && 2026 <= end;
  });
  assert.equal(currentProjects.length, 7);
  for (const item of currentProjects) assert.ok(html.includes(escapeText(item.title)));
  assert.ok(html.includes('href="/wine#alpha-box-dice-apostle"'));
  const ProjectsPage = loadModule("app/projects/page.tsx").default;
  const projectHtml = renderToStaticMarkup(React.createElement(ProjectsPage));
  const featured = projectHtml.match(/<ol class="selected-proj">([\s\S]*?)<\/ol>/)?.[1];
  assert.ok(featured);
  assert.equal((featured.match(/<li[ >]/g) || []).length, 5);
  assert.ok(projectHtml.includes("58건 표시"));
  assert.ok(projectHtml.includes("전체 참여 이력 58건"));
  assert.ok(projectHtml.includes("2016–2027"));
  assert.ok(projectHtml.includes("박사 · 국민대학교 <b>31</b>"));
  assert.ok(projectHtml.includes("2024–2026</time><span>양자보안 기반"));
  const CV = loadModule("app/cv/page.tsx").default;
  const cvHtml = renderToStaticMarkup(React.createElement(CV));
  for (const page of [html, cvHtml]) assert.ok(page.includes("<dt>Research Projects</dt><dd>58</dd>"));
});

test("home selected papers retain the first three and feature the lead-authored IEEE magazine fourth", () => {
  const { default: Home, selectedPapers } = loadModule("app/page.tsx", "\nexport { selectedPapers };");
  assert.deepEqual(Array.from(selectedPapers, item => item.href), [
    "https://doi.org/10.1109/JIOT.2026.3678536",
    "https://doi.org/10.1109/TCE.2026.3686773",
    "https://doi.org/10.1016/j.aej.2025.12.049",
    "https://doi.org/10.1109/MCE.2026.3723065",
  ]);
  assert.ok(selectedPapers.every(item => item.role === "First Author"));
  const html = renderToStaticMarkup(React.createElement(Home));
  assert.ok(html.includes(escapeText(selectedPapers[3].title)));
  assert.equal(selectedPapers[3].year, "2027");
  assert.equal(selectedPapers[3].title, "Inside 5G IoT Remote SIM Provisioning: Security Gaps and Efficiency Tradeoffs");
  assert.equal(selectedPapers[3].venue, "IEEE Consumer Electronics Magazine, 16(1), 139–152, January");
  assert.ok(html.includes(selectedPapers[3].venue));
  assert.ok(!html.includes("IEEE Consumer Electronics Magazine, Early Access"));
  assert.ok(!html.includes("https://doi.org/10.3390/s24247979"));
  const CV = loadModule("app/cv/page.tsx").default;
  assert.ok(renderToStaticMarkup(React.createElement(CV)).includes("https://doi.org/10.3390/s24247979"));
});

test("IEEE MCE article shows Q1 on both home and CV without a Top 5% claim", () => {
  const doi = "https://doi.org/10.1109/MCE.2026.3723065";
  const { journalQuartiles } = loadModule("app/cv/publication-data.ts");
  assert.equal(journalQuartiles[doi], "Q1");
  for (const page of ["app/page.tsx", "app/cv/page.tsx"]) {
    const Page = loadModule(page).default;
    const html = renderToStaticMarkup(React.createElement(Page));
    const record = html.split('<li class="pub">').find(part => part.includes(`href="${doi}"`))?.split("</li>")[0];
    assert.ok(record, `${page} must contain the IEEE MCE article`);
    assert.ok(record.includes('<span class="quartile-badge">Q1</span>'));
    assert.ok(!record.includes('>Q2</span>'));
    assert.ok(!record.includes('top-five'));
  }
});

test("home research threads feature three distinct non-MDPI lead-author top-ranked papers", () => {
  const Home = loadModule("app/page.tsx").default;
  const { journals, journalQuartiles } = loadModule("app/cv/publication-data.ts");
  const { isLeadAuthor } = loadModule("app/cv/publication-stats.ts");
  const html = renderToStaticMarkup(React.createElement(Home));
  const threads = html.match(/<ol class="threads">([\s\S]*?)<\/ol>/)?.[1];
  assert.ok(threads);
  assert.ok(!threads.includes("모델 공개"));
  assert.ok(!threads.includes("https://github.com/yonghoko/ProVerif"));
  const links = [...threads.matchAll(/href="(https:\/\/doi\.org\/[^"\s]+)"/g)].map(match => match[1]);
  assert.deepEqual(links, [
    "https://doi.org/10.1109/TCE.2026.3686773",
    "https://doi.org/10.1016/j.aej.2025.12.049",
    "https://doi.org/10.1109/JIOT.2026.3678536",
  ]);
  for (const href of links) {
    const publication = journals.find(item => item.href === href);
    assert.ok(publication && isLeadAuthor(publication));
    assert.equal(journalQuartiles[href], "Q1 Top 5%");
    assert.ok(!href.includes("10.3390/"));
  }
});

test("doctoral thesis keeps its format without a file link and uses the requested Ph.D. label", () => {
  const Page = loadModule("app/cv/page.tsx").default;
  const html = renderToStaticMarkup(React.createElement(Page));
  assert.ok(html.includes('class="thesis-link thesis-text"><span>Doctoral thesis</span>차세대 이동통신을 위한 6G-AKA: 정책 기반 인증 및 키 합의 프레임워크의 설계와 보안성 검증</div>'));
  assert.ok(html.includes('<span class="when">Ph.D.</span><div><h3>Cyber Security</h3>'));
  assert.ok(!html.includes("Ph.D. Candidate"));
  const education = html.match(/id="education">([\s\S]*?)<\/section>/)?.[1];
  assert.ok(education && !education.includes('class="when">Present</span>'));
  const experience = html.match(/id="experience">([\s\S]*?)<\/section>/)?.[1];
  assert.match(experience, />2027<\/time>.*ACADEMIC RESEARCH.*국민대학교.*선임연구원 \(Postdoctoral Researcher\).*2020 - 2023<\/time>.*PUBLIC ENTERPRISE.*<h3>제주국제자유도시개발센터<\/h3>/s);
  assert.ok(!/<a[^>]*>[^<]*<span>Doctoral thesis/.test(html));
});

test("Wine Notes renders the complete 111-wine collection and original image bindings", () => {
  const { wines } = loadModule("data/wines.ts");
  const Page = loadModule("app/wine/page.tsx").default;
  const html = renderToStaticMarkup(React.createElement(Page));
  assert.equal(wines.length, 111);
  for (const wine of wines) {
    assert.ok(html.includes(escapeText(wine.name)), `Missing wine name: ${wine.name}`);
    assert.ok(html.includes(`src="${escapeText(wine.image)}"`), `Missing wine photo: ${wine.name}`);
  }
  assert.ok(html.includes('href="/wine/beyond"'));
});

test("wine detail keeps every descriptive field, exact personal note, and filtered navigation controls", () => {
  const source = readFileSync(path.join(root, "app/wine/page.tsx"), "utf8");
  const ast = ts.createSourceFile("wine.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const detail = ast.statements.find(node => ts.isFunctionDeclaration(node) && node.parameters.some(parameter =>
    ts.isObjectBindingPattern(parameter.name) && parameter.name.elements.some(element => element.name.getText(ast) === "wine")));
  assert.ok(detail?.name, "Expected an independently renderable wine detail component");
  const { PreservationDetail } = loadModule("app/wine/page.tsx", `\nexport { ${detail.name.text} as PreservationDetail };`);
  const wine = { slug: "preservation-fixture", name: "Preservation Wine 2021", image: "/wines/fixture.jpg", vintage: 2021,
    producer: "Producer fixture", country: "Country fixture", region: "Region fixture", grapes: ["Grape A", "Grape B"],
    price: "13-14만원", aromas: ["Aroma A", "Aroma B"], palate: "Palate fixture", body: 2, acidity: 3, tannin: 4,
    pairings: ["Food A", "Food B", "Food C"], oneLine: "사용자가 남긴 한줄평 - 그대로 보존" };
  const html = renderToStaticMarkup(React.createElement(PreservationDetail, {
    wine, onClose() {}, onPrevious() {}, onNext() {}, position: 2, total: 3,
  }));
  for (const value of [wine.name, wine.vintage, wine.producer, wine.country, wine.region, ...wine.grapes,
    wine.price, ...wine.aromas, wine.palate, ...wine.pairings, wine.oneLine]) {
    assert.ok(html.includes(escapeText(value)), `Missing detail value: ${value}`);
  }
  for (const label of ["바디", "산도", "타닌", "이전 와인", "다음 와인", "닫기"]) assert.ok(html.includes(label), label);
  for (const value of [wine.body, wine.acidity, wine.tannin]) assert.ok(html.includes(`5점 중 ${value}점`));

  // Check every real note as well as the comprehensive fixture: preserved source
  // arrays alone do not prove that the UI still shows their full contents.
  const { wines } = loadModule("data/wines.ts");
  for (const record of wines) {
    const detailHtml = renderToStaticMarkup(React.createElement(PreservationDetail, {
      wine: record, onClose() {}, onPrevious() {}, onNext() {}, position: 1, total: wines.length,
    }));
    const values = [record.name, record.vintage, record.producer, record.country, record.region,
      ...(record.grapes ?? []), record.price, ...(record.aromas ?? []), record.palate,
      ...(record.pairings ?? []), record.oneLine].filter(value => value !== undefined && value !== null);
    for (const value of values) assert.ok(detailHtml.includes(escapeText(value)), `${record.slug}: missing ${value}`);
  }
});

test("wine navigation still integrates with browser Back and keyboard navigation", () => {
  const source = readFileSync(path.join(root, "app/wine/page.tsx"), "utf8");
  const ast = ts.createSourceFile("wine.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const calls = [];
  const strings = new Set();
  function visit(node) {
    if (ts.isCallExpression(node)) calls.push(node.expression.getText(ast).replace(/\?\./g, "."));
    if (ts.isStringLiteral(node)) strings.add(node.text);
    ts.forEachChild(node, visit);
  }
  visit(ast);
  for (const method of ["history.pushState", "history.replaceState", "history.back"]) {
    assert.ok(calls.some(call => call.endsWith(method)), `Missing ${method}`);
  }
  for (const event of ["popstate", "Escape", "ArrowLeft", "ArrowRight"]) assert.ok(strings.has(event), event);
  // Filtering and the two search modes must stay connected to the canonical matcher.
  assert.ok(calls.some(call => call.endsWith("matchesWine")));
  assert.ok(strings.has("name") && strings.has("pairing"));
});

test("Beyond Wine preserves all 34 names, full descriptions, categories, and photos", () => {
  const { drinks } = loadModule("data/drinks.ts");
  const Page = loadModule("app/wine/beyond/page.tsx").default;
  const html = renderToStaticMarkup(React.createElement(Page));
  assert.equal(drinks.length, 34);
  for (const drink of drinks) {
    for (const value of [drink.name, drink.description, drink.category]) assert.ok(html.includes(escapeText(value)), `${drink.slug}: ${value}`);
    assert.ok(html.includes(`src="${escapeText(drink.image)}"`), drink.slug);
  }
});

test("full publication archive preserves all 19 records and only links DOI targets", () => {
  const { conferencePublications } = loadModule("data/conference-publications.ts");
  const Page = loadModule("app/publications/page.tsx").default;
  const html = renderToStaticMarkup(React.createElement(Page));
  assert.equal(conferencePublications.length, 19);
  const links = [...html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)];
  for (const publication of conferencePublications) {
    for (const value of [publication.title, publication.authors, publication.venue, publication.date, publication.details].filter(Boolean)) {
      assert.ok(html.includes(escapeText(value)), `Missing publication field: ${value}`);
    }
    const titleLinks = links.filter(link => link[2].replace(/<[^>]*>/g, "").includes(escapeText(publication.title)));
    if (publication.doi) assert.ok(titleLinks.some(link => link[1].includes(`href="${escapeText(publication.doi)}"`)), publication.title);
    else assert.equal(titleLinks.length, 0, `Publication without a verified target should not be linked: ${publication.title}`);
  }
});

test("non-DOI conference titles remain unlinked in the CV including awards", () => {
  const { conferencePublications } = loadModule("data/conference-publications.ts");
  const Page = loadModule("app/cv/page.tsx").default;
  const html = renderToStaticMarkup(React.createElement(Page));
  const links = [...html.matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/g)];
  for (const item of conferencePublications.filter(item => !item.doi)) {
    assert.ok(!links.some(link => link[1].replace(/<[^>]*>/g, "").includes(escapeText(item.title))), item.title);
  }
  assert.ok(html.includes('<span class="award-paper">A Hybrid EDHOC Protocol</span>'));
  assert.ok(!html.includes("mobisec2025/programbook/") && !html.includes("#talk:301"));
});

test("conference dates use verified presentation dates with event-start fallback", () => {
  const { conferencePublications } = loadModule("data/conference-publications.ts");
  const dates = new Map(conferencePublications.map(item => [item.title, item.date]));
  for (const [title, date] of [
    ["A Hybrid EDHOC Protocol", "2025-12-17"],
    ["Unified Formal Verification of Security Requirements in the TLS Family", "2025-12-17"],
    ["Comprehensive Formal Verification of EAP-AKA’-FS Using ProVerif: Ensuring Robustness in Future Mobile Networks", "2024-12-18"],
    ["무선 공유기 펌웨어 업데이트 취약점 공격 시나리오", "2017-06-23"],
    ["SA 기반 5G 시스템의 포스트 양자 암호 전환을 위한 양자내성암호 적용 및 보안성 분석", "2024-06-20"],
  ]) assert.equal(dates.get(title), date, title);
});

test("CV retains all selected conference records and the full archive route", () => {
  const { selectedConferencePublications } = loadModule("data/conference-publications.ts");
  const Page = loadModule("app/cv/page.tsx").default;
  const html = renderToStaticMarkup(React.createElement(Page));
  assert.equal(selectedConferencePublications.length, 4);
  for (const item of selectedConferencePublications) {
    for (const value of [item.title, item.authors, item.venue]) assert.ok(html.includes(escapeText(value)), `Selected conference missing: ${value}`);
  }
  assert.ok(html.includes('href="/publications"'));
  for (const pdf of ["/theses/espmu-efficient-security-protocol-military-uav.pdf", "/papers/internet-router-firmware-update-vulnerability-analysis.pdf"]) {
    assert.ok(html.includes(`href="${pdf}"`), `Missing PDF link: ${pdf}`);
  }
});

test("historical journal quartiles use JCR available at publication, not current SJR", () => {
  const { journalQuartiles } = loadModule("app/cv/publication-data.ts");
  for (const [doi, expected] of [
    ["10.1109/ACCESS.2018.2856368", "Q1"],
    ["10.3390/s21062057", "Q1"],
    ["10.3966/160792642020012101021", "Q4"],
    ["10.3390/app14219726", "Q1"],
    ["10.3390/app142311152", "Q1"],
  ]) assert.equal(journalQuartiles[`https://doi.org/${doi}`], expected, doi);
});

test("IEICE uses the existing journal format without private payment or submission metadata", () => {
  const { journals, underReviewJournalCount } = loadModule("app/cv/publication-data.ts");
  assert.equal(journals.length, 18);
  assert.equal(underReviewJournalCount, 7);
  const item = journals.find(item => item.venue.startsWith("IEICE Transactions"));
  assert.ok(item);
  assert.equal(item.venue, "IEICE Transactions on Information and Systems, E110-D(6), June");
  assert.equal(item.year, "2027");
  assert.equal(item.role, "First Author");
  assert.equal(item.quartile, "Q4");
  assert.equal(item.href, "https://www.jstage.jst.go.jp/article/transinf/advpub/0/advpub_2026NXL0003/_article/-char/en");
  assert.deepEqual(Object.keys(item).sort(), ["href", "quartile", "role", "title", "venue", "year"]);
  for (const pagePath of ["app/page.tsx", "app/cv/page.tsx"]) {
    const Page = loadModule(pagePath).default;
    const html = renderToStaticMarkup(React.createElement(Page));
    for (const forbidden of ["APC", "납부", "paymentStatus", "mail.google.com", "payment_method_e.aspx", "accepted-publications", "게재 완료 논문 수와 구분", "채택 통지", "평가 2026", "Early Access 예정"]) {
      assert.ok(!html.includes(forbidden), pagePath + " exposes " + forbidden);
    }
  }
  const { PublicationItem } = loadModule("app/cv/publication-list.tsx");
  const record = renderToStaticMarkup(React.createElement(PublicationItem, {item}));
  assert.ok(record.includes('<li class="pub">'));
  assert.ok(record.includes('<h3><a href="' + item.href + '" target="_blank" rel="noreferrer">' + escapeText(item.title) + '</a></h3>'));
  assert.equal((record.match(/<a /g) || []).length, 1);
  assert.ok(record.includes('quartile-badge'));
  const CV = loadModule("app/cv/page.tsx").default;
  const html = renderToStaticMarkup(React.createElement(CV));
  const journalsSection = html.match(/<section class="cv-sec" id="publications">([\s\S]*?)<\/section>/)?.[1];
  assert.ok(journalsSection.includes(record));
  assert.equal(html.split(escapeText(item.title)).length - 1, 1);
  assert.ok(html.includes("SCI(E) 논문 7편 심사 중"));
});
