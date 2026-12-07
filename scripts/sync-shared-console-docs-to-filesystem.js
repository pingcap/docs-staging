const fs = require("fs");
const path = require("path");

const filename = "tidb-cloud-console-auditing.md";
const sourceLink = `/tidb-cloud/${filename}`;
const targetLink = `/tidb-cloud-filesystem/${filename}`;

function syncSharedConsoleDocsToFilesystem(markdownRoot) {
  for (const language of ["en", "zh", "ja"]) {
    const filesystemRoot = path.join(markdownRoot, language, "tidb-cloud-filesystem", "master");
    const tocPath = path.join(filesystemRoot, "TOC-tidb-cloud-filesystem.md");
    const targetPath = path.join(filesystemRoot, "tidb-cloud-filesystem", filename);
    const toc = fs.existsSync(tocPath) ? fs.readFileSync(tocPath, "utf8") : "";
    let referenced = false;

    // Match TOC list links only, preserving translated labels, anchors, and titles.
    // Accept the rewritten path too so reruns refresh the copy from its source.
    const rewrittenToc = toc.replace(
      /^(\s*[-*+]\s+\[[^\r\n]*?\]\(\s*<?)(\/tidb-cloud(?:-filesystem)?\/tidb-cloud-console-auditing\.md)(?=[#\s)>])/gm,
      (match, prefix, link) => {
        if (link === sourceLink || link === targetLink) {
          referenced = true;
          return prefix + targetLink;
        }
        return match;
      }
    );

    if (!referenced) {
      fs.rmSync(targetPath, { force: true });
      continue;
    }

    const sourcePath = path.join(markdownRoot, language, "tidbcloud", "master", "tidb-cloud", filename);
    if (!fs.existsSync(sourcePath)) {
      throw new Error(`Filesystem TOC references console auditing, but the ${language} source is missing: ${sourcePath}`);
    }

    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
    fs.copyFileSync(sourcePath, targetPath);
    if (rewrittenToc !== toc) fs.writeFileSync(tocPath, rewrittenToc);
    console.log(`Synced ${language} console auditing into Filesystem docs`);
  }
}

if (require.main === module) {
  syncSharedConsoleDocsToFilesystem(path.resolve(__dirname, "../markdown-pages"));
}

module.exports = { syncSharedConsoleDocsToFilesystem };
