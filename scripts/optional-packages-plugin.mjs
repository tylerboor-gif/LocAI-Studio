// ── scripts/optional-packages-plugin.mjs (v6.8.8.1 re-check, Ty item 6) — a missing on-demand package fails where it is used ──
// Ty (11-24) pulled Gate D without running `npm install`, and LocAI failed at load: "Failed to resolve import
// @sparkjsdev/spark". Vite resolves even a dynamic import() when it transforms the importing file, and a file it cannot
// transform fails every file that imports it, up to the app's root (and raises the error overlay over the page).
// For the dev server only, this resolves a listed package that is not installed to a small module that throws when it
// is loaded, so the import() that asked for it rejects at the moment it is used — the 3D copy then stays a photo and
// says to run npm install (ShapeSlot, shapeReadout) — and nothing else on the page is touched. An installed package
// resolves exactly as before, and a build is never changed (`apply: 'serve'`): a build still fails on a missing package.
export const OPTIONAL_PACKAGES = Object.freeze(['@sparkjsdev/spark']);
const PREFIX = '\0locai-missing-package:';

/** The module served in place of a package that is not installed: it throws, with what to do, when it is loaded. */
export function missingPackageModule(name) {
  return `throw new Error(${JSON.stringify(`The package ${name} is not installed. Quit LocAI, run npm install in the LocAI folder, and start it again.`)});\nexport {};\n`;
}

export function optionalPackagesPlugin(names = OPTIONAL_PACKAGES) {
  return {
    name: 'locai-optional-packages',
    apply: 'serve',
    enforce: 'pre',
    async resolveId(id, importer, options) {
      if (!names.includes(id)) return null;
      const found = await this.resolve(id, importer, { ...options, skipSelf: true });
      return found ?? `${PREFIX}${id}`;
    },
    load(id) { return id.startsWith(PREFIX) ? missingPackageModule(id.slice(PREFIX.length)) : null; },
  };
}
