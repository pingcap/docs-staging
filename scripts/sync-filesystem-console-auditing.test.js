const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { syncFilesystemConsoleAuditing } = require("./sync-filesystem-console-auditing");

const filename = "tidb-cloud-console-auditing.md";
const sourceLink = `/tidb-cloud/${filename}`;
const targetLink = `/tidb-cloud-filesystem/${filename}`;

function test(name, run) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "filesystem-auditing-"));
  try {
    run(root);
    console.log(`PASS: ${name}`);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

function fixture(root, language, toc, content = `${language} audit content`) {
  const filesystemRoot = path.join(root, language, "tidb-cloud-filesystem/master");
  const tocPath = path.join(filesystemRoot, "TOC-tidb-cloud-filesystem.md");
  const targetPath = path.join(filesystemRoot, "tidb-cloud-filesystem", filename);
  const sourcePath = path.join(root, language, "tidbcloud/master/tidb-cloud", filename);
  fs.mkdirSync(filesystemRoot, { recursive: true });
  fs.mkdirSync(path.dirname(sourcePath), { recursive: true });
  fs.writeFileSync(tocPath, toc);
  fs.writeFileSync(sourcePath, content);
  return { tocPath, targetPath, sourcePath };
}

test("each language uses its own source and preserves its label and anchor", (root) => {
  const fixtures = ["en", "zh", "ja"].map((language) => {
    const label = { en: "Console Audit Logging", zh: "控制台审计日志", ja: "コンソール監査ログ" }[language];
    const toc = `## GUIDES\n\n- [${label}](${sourceLink}#console-audit-event-types)\n- [Other](/tidb-cloud/other.md)\n`;
    return { ...fixture(root, language, toc), toc, language };
  });
  syncFilesystemConsoleAuditing(root);
  for (const item of fixtures) {
    assert.strictEqual(fs.readFileSync(item.targetPath, "utf8"), `${item.language} audit content`);
    assert.strictEqual(fs.readFileSync(item.sourcePath, "utf8"), `${item.language} audit content`);
    assert.strictEqual(fs.readFileSync(item.tocPath, "utf8"), item.toc.replace(sourceLink, targetLink));
  }
});

test("TOC membership is independent for each language", (root) => {
  const en = fixture(root, "en", `- [Audit](${sourceLink})\n`);
  const zh = fixture(root, "zh", "- [Other](/tidb-cloud/other.md)\n");
  syncFilesystemConsoleAuditing(root);
  assert(fs.existsSync(en.targetPath));
  assert(!fs.existsSync(zh.targetPath));
  assert(!fs.existsSync(path.join(root, "ja")));
});

test("reruns refresh translated content without changing an already rewritten TOC", (root) => {
  const toc = `  - [Audit](<${sourceLink}> "Audit title")\n`;
  const item = fixture(root, "ja", toc);
  syncFilesystemConsoleAuditing(root);
  fs.writeFileSync(item.sourcePath, "updated Japanese content");
  syncFilesystemConsoleAuditing(root);
  assert.strictEqual(fs.readFileSync(item.targetPath, "utf8"), "updated Japanese content");
  assert.strictEqual(fs.readFileSync(item.tocPath, "utf8"), toc.replace(sourceLink, targetLink));
});

test("removing the link or TOC cleans up the generated copy", (root) => {
  const item = fixture(root, "en", `- [Audit](${sourceLink})\n`);
  syncFilesystemConsoleAuditing(root);
  fs.writeFileSync(item.tocPath, "- [Other](/tidb-cloud/other.md)\n");
  syncFilesystemConsoleAuditing(root);
  assert(!fs.existsSync(item.targetPath));
  fs.writeFileSync(item.tocPath, `- [Audit](${sourceLink})\n`);
  syncFilesystemConsoleAuditing(root);
  fs.unlinkSync(item.tocPath);
  syncFilesystemConsoleAuditing(root);
  assert(!fs.existsSync(item.targetPath));
  assert(fs.existsSync(item.sourcePath));
});

test("a missing translated source fails before rewriting its TOC", (root) => {
  const toc = `- [Audit](${sourceLink})\n`;
  const item = fixture(root, "zh", toc);
  fs.unlinkSync(item.sourcePath);
  assert.throws(() => syncFilesystemConsoleAuditing(root), /zh source is missing/);
  assert.strictEqual(fs.readFileSync(item.tocPath, "utf8"), toc);
  assert(!fs.existsSync(item.targetPath));
});

test("plain text and similarly named files do not trigger copying", (root) => {
  const toc = `${sourceLink}\n- [Other](${sourceLink}.backup)\n- [Other](https://example.com${sourceLink})\n`;
  const item = fixture(root, "en", toc);
  syncFilesystemConsoleAuditing(root);
  assert.strictEqual(fs.readFileSync(item.tocPath, "utf8"), toc);
  assert(!fs.existsSync(item.targetPath));
});
