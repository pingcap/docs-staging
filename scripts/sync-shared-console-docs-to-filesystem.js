const fs = require("fs");
const path = require("path");

// shared-console-docs.json lists files relative to the source tidb-cloud/ folder
// that can also be used by the Filesystem TOC. For each language, copy a listed
// file and rewrite its link only when that language's Filesystem TOC references it.
const sharedConsoleDocs = require("./shared-console-docs.json");

function syncSharedConsoleDocsToFilesystem(markdownRoot, filenames = sharedConsoleDocs) {
  const filesByLink = new Map(filenames.flatMap((filename) => [
    [`/tidb-cloud/${filename}`, filename],
    [`/tidb-cloud-filesystem/${filename}`, filename],
  ]));
  for (const language of ["en", "zh", "ja"]) {
    const filesystemRoot = path.join(markdownRoot, language, "tidb-cloud-filesystem", "master");
    const tocPath = path.join(filesystemRoot, "TOC-tidb-cloud-filesystem.md");
    const toc = fs.existsSync(tocPath) ? fs.readFileSync(tocPath, "utf8") : "";
    const referenced = new Set();

    // Match TOC list links only, preserving translated labels, anchors, and titles.
    // Accept the rewritten path too so reruns refresh the copy from its source.
    const rewrittenToc = toc.replace(
      /^(\s*[-*+]\s+\[[^\r\n]*?\]\(\s*<?)(\/tidb-cloud(?:-filesystem)?\/[^#\s)>]+\.md)(?=[#\s)>])/gm,
      (match, prefix, link) => {
        const filename = filesByLink.get(link);
        if (filename) {
          referenced.add(filename);
          return prefix + `/tidb-cloud-filesystem/${filename}`;
        }
        return match;
      }
    );

    for (const filename of filenames) {
      const targetPath = path.join(filesystemRoot, "tidb-cloud-filesystem", filename);
      if (!referenced.has(filename)) {
        fs.rmSync(targetPath, { force: true });
        continue;
      }

      const sourcePath = path.join(markdownRoot, language, "tidbcloud", "master", "tidb-cloud", filename);
      if (!fs.existsSync(sourcePath)) {
        throw new Error(`Filesystem TOC references ${filename}, but the ${language} source is missing: ${sourcePath}`);
      }

      fs.mkdirSync(path.dirname(targetPath), { recursive: true });
      fs.copyFileSync(sourcePath, targetPath);
      console.log(`Synced ${language} ${filename} into Filesystem docs`);
    }
    if (rewrittenToc !== toc) fs.writeFileSync(tocPath, rewrittenToc);
  }
}

if (require.main === module) {
  syncSharedConsoleDocsToFilesystem(path.resolve(__dirname, "../markdown-pages"));
}

module.exports = { syncSharedConsoleDocsToFilesystem };
