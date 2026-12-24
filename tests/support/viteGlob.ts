// The app reads its saved qualification runs with Vite's import.meta.glob. A test that mounts the whole App imports this first:
// the bundle is one module, so this import.meta is the App's, and there are no saved runs to read.
Object.assign(import.meta, { glob: () => ({}) });
