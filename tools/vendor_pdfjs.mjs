import { cp, mkdir, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const source = join(root, "node_modules", "pdfjs-dist");
const destination = join(
  root,
  "src",
  "PdfReader",
  "wwwroot",
  "vendor",
  "pdfjs",
);

await rm(destination, { recursive: true, force: true });
await mkdir(join(destination, "build"), { recursive: true });

for (const file of ["pdf.mjs", "pdf.worker.mjs"]) {
  await cp(join(source, "build", file), join(destination, "build", file));
}

for (const directory of ["cmaps", "standard_fonts", "wasm"]) {
  await cp(join(source, directory), join(destination, directory), {
    recursive: true,
  });
}

await cp(join(source, "LICENSE"), join(destination, "LICENSE"));
console.log(`Vendored PDF.js into ${destination}`);
