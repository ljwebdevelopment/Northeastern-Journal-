/**
 * Test-only module resolution, so tests can import app code the way Next
 * resolves it:
 *   - "@/foo" maps to src/foo (.ts, .tsx or /index.ts), like tsconfig paths
 *   - "next/headers" gets the extension Node needs
 *   - "server-only" (provided by Next at build time) is an empty module
 */
import { existsSync, statSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../src");
const EMPTY = "data:text/javascript,export {};";

function withExtension(base) {
  for (const candidate of [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`]) {
    if (/\.(ts|tsx|mjs|js)$/.test(candidate) && existsSync(candidate) && statSync(candidate).isFile()) {
      return candidate;
    }
  }
  return null;
}

export async function resolve(specifier, context, next) {
  if (specifier === "server-only") return { url: EMPTY, shortCircuit: true };
  // Next ships "next/headers.js"; its bundler adds the extension, Node doesn't.
  if (specifier === "next/headers") return next("next/headers.js", context);
  if (specifier.startsWith("@/")) {
    const file = withExtension(path.join(SRC, specifier.slice(2)));
    if (file) return { url: pathToFileURL(file).href, shortCircuit: true };
  }
  // Extensionless relative imports inside src ("./resend").
  if (specifier.startsWith(".") && context.parentURL?.includes("/src/")) {
    const base = path.resolve(path.dirname(fileURLToPath(context.parentURL)), specifier);
    const file = withExtension(base);
    if (file) return { url: pathToFileURL(file).href, shortCircuit: true };
  }
  return next(specifier, context);
}
