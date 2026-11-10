/// <reference types="vite/client" />
// Declares the ambient module types Vite provides at build time (CSS side-effect
// imports, ?url / ?raw suffixes, import.meta.env). Without this, `import
// './index.css'` in main.tsx is TS2307 — an error the build gate was skipping
// rather than fixing.

// v4.10.1 — package.json's version, injected by vite.config.ts's `define`.
// Compared against types.ts's APP_VERSION by the smoke test, so the C11 rule
// ("version in types.ts AND package.json") is asserted rather than trusted.
declare const __PKG_VERSION__: string;

declare const __LOCAI_SOURCE__: { commit: string; tree: string; dirty: boolean };
