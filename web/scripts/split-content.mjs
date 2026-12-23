import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";

const CHARACTERS_PER_MINUTE = 650;

// Split the full payload into what the reader needs at each moment:
// a small index for the catalogue, one file per document, and body text for search.
export function splitContent({ documents, ...meta }) {
  return {
    index: {
      ...meta,
      documents: documents.map(({ markdown, text, id, ...listing }) => ({
        ...listing,
        readMinutes: Math.max(1, Math.ceil(text.length / CHARACTERS_PER_MINUTE)),
      })),
    },
    search: Object.fromEntries(documents.map((document) => [document.path, document.text])),
    bodies: documents.map(({ path: documentPath, markdown }) => ({ path: documentPath, markdown })),
  };
}

export async function writeSplitContent(payload, directory) {
  const { index, search, bodies } = splitContent(payload);
  const root = path.resolve(directory);
  // The directory only holds generated files, so documents removed upstream must not linger.
  await rm(root, { recursive: true, force: true });
  await mkdir(root, { recursive: true });
  for (const body of bodies) {
    const target = path.resolve(root, "docs", `${body.path}.json`);
    if (!target.startsWith(path.join(root, "docs") + path.sep)) {
      throw new Error(`Refusing to write outside the content directory: ${body.path}`);
    }
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, JSON.stringify(body), "utf8");
  }
  await writeFile(path.join(root, "search.json"), JSON.stringify(search), "utf8");
  await writeFile(path.join(root, "index.json"), JSON.stringify(index), "utf8");
}
