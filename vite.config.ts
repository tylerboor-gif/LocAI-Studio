import { execFileSync } from 'node:child_process'
import { defineConfig, type UserConfig } from 'vite'
import react from '@vitejs/plugin-react'
import https from 'node:https'
import { readFileSync } from 'node:fs'
// @ts-expect-error JS plugin alongside the TS vite config
import { grokPwaPlugin } from './scripts/grok-pwa-plugin.mjs'
// @ts-expect-error JS plugin alongside the TS vite config
import { appEnvPlugin } from './scripts/app-env-plugin.mjs'
// @ts-expect-error JS plugin alongside the TS vite config
import { alibabaMediationMiddleware } from './scripts/alibaba-mediation.mjs'
// @ts-expect-error JS plugin alongside the TS vite config
import { optionalPackagesPlugin } from './scripts/optional-packages-plugin.mjs'

/* ── v6.4.3 (§4) — ALIBABA SAME-ORIGIN MEDIATION ─────────────────────────────
   Alibaba is the one provider whose host is per-connection
   (`{workspace}.{region}.maas.aliyuncs.com`), so it cannot live in PROXY_TABLE
   — a static `target` cannot express it. v6.4.2 therefore had the browser call
   the workspace host directly, and the owner's smoke proved that dies at CORS
   preflight before Alibaba ever sees the request.

   This is a plugin rather than a proxy entry, registered in BOTH
   `configureServer` and `configurePreviewServer` for exactly the reason
   PROXY_TABLE is spread into both: dev and preview must not drift. The upstream
   is constructed by the validator in scripts/alibaba-mediation.mjs from an
   enumerated region and a strictly checked workspace id; no hostname is ever
   read from the request. */
function alibabaMediationPlugin() {
  const middleware = alibabaMediationMiddleware(https, noKeepAlive)
  return {
    name: 'locai-alibaba-mediation',
    configureServer(server: { middlewares: { use: (fn: unknown) => void } }) { server.middlewares.use(middleware) },
    configurePreviewServer(server: { middlewares: { use: (fn: unknown) => void } }) { server.middlewares.use(middleware) },
  }
}

const BUILD_SOURCE = (() => {
  try {
    const git = (args: string[]) => execFileSync('git', args, { cwd: new URL('.', import.meta.url), encoding: 'utf8', timeout: 5000 }).trim();
    return { commit: git(['rev-parse', 'HEAD']), tree: git(['rev-parse', 'HEAD^{tree}']), dirty: !!git(['status', '--porcelain', '--untracked-files=normal']) };
  } catch { return { commit: 'unknown', tree: 'unknown', dirty: true }; }
})();

const PKG_VERSION = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')).version

/* ⚠️ v5.2.8 — ROLLED BACK, AND TY WAS RIGHT TO STOP ME.
 *
 * v5.2.7.6 replaced this with a pooled keep-alive agent, on the theory that
 * `Connection: close` was cutting large POSTs short. The evidence was `socket
 * hang up` and `ETIMEDOUT` across three providers at once — which a NETWORK
 * OUTAGE explains completely, and which Ty confirmed was happening at the time.
 *
 * So I changed working infrastructure to fix a problem that was not ours. This
 * config has carried every request this app has ever made; the replacement had
 * never served one. "It also would have helped" is not evidence, and a proxy
 * that works is not a place to test a hypothesis.
 * Restored exactly. If a large-body failure ever reproduces on a healthy
 * network, that is the moment to revisit it — with a repro rather than a
 * theory.
 */
const noKeepAlive = new https.Agent({ keepAlive: false, maxSockets: 64 })
const LONG = { timeout: 600000, proxyTimeout: 600000 }
const COMMON = { changeOrigin: true, secure: true, agent: noKeepAlive, headers: { Connection: 'close' } }

/* v6.1.2 — ONE PROXY TABLE, TWO RUNTIMES.
   This lived inline under `server`, which is dev only: `vite preview` served
   the built bundle with no proxy, so every provider call and the launcher
   404'd and the app looked broken for reasons that had nothing to do with the
   build. Named once, spread into both. */
const PROXY_TABLE: NonNullable<UserConfig['server']>['proxy'] = {
      /* v6.0 — the local launcher (scripts/dev-local.mjs). Loopback only. */
      '/launcher': {
        target: 'http://127.0.0.1:8890',
        rewrite: (path: string) => path.replace(/^\/launcher/, ''),
        changeOrigin: true,
        ws: true,   // v6.8.8.13 s4: TIA Link (/launcher/tai/link/v1), the launcher's one WebSocket; the page's Origin goes with it unchanged
        /* v6.6.3 — a full verification profile (typecheck → tests → build) can
           run for many minutes; each script is bounded at 10 min server-side. */
        timeout: 2_700_000,
        proxyTimeout: 2_700_000,
        /* v6.8.8.13 s3 — an answer the launcher cut off midway (LocAI Vault stopped while a reply streamed) is cut off for the page too.
           The proxy passes on an end but not a break, so the page would wait for the rest forever. */
        configure: proxy => { proxy.on('proxyRes', (from, _req, res) => { from.on('close', () => { if (!from.complete) res.destroy(); }); }); },
      },
      '/mgmt': {
        target: 'https://management-api.x.ai',
        rewrite: (path: string) => path.replace(/^\/mgmt/, ''),
        ...COMMON,
        ...LONG,
      },
      '/openai': {
        target: 'https://api.openai.com',
        rewrite: (path: string) => path.replace(/^\/openai/, ''),
        ...COMMON,
        ...LONG,
      },
      '/anthropic': {
        target: 'https://api.anthropic.com',
        rewrite: (path: string) => path.replace(/^\/anthropic/, ''),
        ...COMMON,
        ...LONG,
        configure: (proxy) => {
          proxy.on('proxyReq', (proxyReq) => {
            proxyReq.removeHeader('origin');
            proxyReq.removeHeader('referer');
          });
        },
      },
      '/kimi': {
        target: 'https://api.moonshot.ai',
        rewrite: (path: string) => path.replace(/^\/kimi/, ''),
        ...COMMON,
        ...LONG,
      },
      /* ── v6.4.2 — the three new providers ───────────────────────────────────
         DeepSeek and Z.ai have one fixed host each, so a static proxy entry
         works exactly as Kimi's does.

         Alibaba has NO entry, and that is deliberate rather than an omission:
         its host is `{workspaceId}.{region}.maas.aliyuncs.com`, derived from the
         user's connection, so there is no single target to declare here. The
         Alibaba adapter builds an absolute URL instead. If browser CORS turns
         out to block it, the fix is a path-parameterised proxy, not a guessed
         static host — recorded in FOLLOWUPS. */
      '/deepseek': {
        target: 'https://api.deepseek.com',
        rewrite: (path: string) => path.replace(/^\/deepseek/, ''),
        ...COMMON,
        ...LONG,
      },
      '/zai': {
        target: 'https://api.z.ai',
        rewrite: (path: string) => path.replace(/^\/zai/, ''),
        ...COMMON,
        ...LONG,
      },
      '/imgen': {
        target: 'https://imgen.x.ai',
        rewrite: (path: string) => path.replace(/^\/imgen/, ''),
        ...COMMON,
        ...LONG,
      },
      '/v1': {
        target: 'https://api.x.ai',
        ...COMMON,
        ...LONG,
      },
      '/forge': {
        target: 'http://127.0.0.1:7860',
        rewrite: (path: string) => path.replace(/^\/forge/, ''),
        changeOrigin: true,
        secure: false,
        ...LONG,
      },
      '/comfy': {
        target: 'http://127.0.0.1:8188',
        rewrite: (path: string) => path.replace(/^\/comfy/, ''),
        changeOrigin: true,
        secure: false,
        ws: true,
        headers: {
          Origin: 'http://127.0.0.1:8188',
          Referer: 'http://127.0.0.1:8188/',
        },
        ...LONG,
      },
      /* ── v6.4.2 — PROVIDER ASSET CDNs ────────────────────────────────────────
         Same job as `/xai-cdn` below: a generated asset lives on a provider CDN
         that does not promise permissive CORS, so it is fetched through this
         app's own origin instead of directly from the browser. Required because
         every v6.4.2 provider URL expires (24h for Alibaba, 30 days for Z.ai),
         so the bytes must be archived into the Gallery on receipt.

         The two legacy Alibaba origins remain for old archived references.
         New Qwen/Wan results do not depend on this static list: the Alibaba
         middleware authorizes the exact URL observed in an authenticated poll
         for one short-lived same-origin fetch. */
      '/alibaba-cdn': {
        target: 'https://dashscope-result-sgp.oss-ap-southeast-1.aliyuncs.com',
        rewrite: (path: string) => path.replace(/^\/alibaba-cdn/, ''),
        ...COMMON,
        ...LONG,
      },
      '/alibaba-cdn-cn': {
        target: 'https://dashscope-result-bj.oss-cn-beijing.aliyuncs.com',
        rewrite: (path: string) => path.replace(/^\/alibaba-cdn-cn/, ''),
        ...COMMON,
        ...LONG,
      },
      '/zai-cdn': {
        target: 'https://aigc-files.bigmodel.cn',
        rewrite: (path: string) => path.replace(/^\/zai-cdn/, ''),
        ...COMMON,
        ...LONG,
      },
      '/xai-cdn': {
        target: 'https://vidgen.x.ai',
        rewrite: (path: string) => path.replace(/^\/xai-cdn/, ''),
        ...COMMON,
        ...LONG,
      },
      '/gemini': {
        target: 'https://generativelanguage.googleapis.com',
        rewrite: (path: string) => path.replace(/^\/gemini/, ''),
        ...COMMON,
        ...LONG,
      },
    };

/** v6.6.6.2 Gate D — runtime state is not application source.
 *
 * Registered-root staging writes hundreds of files beneath
 * `.locai/code-workspaces/**`. Before this ignore existed, Vite's real watcher
 * emitted add/change events for those files while the owner was still in New
 * Job. Keep the exclusion deliberately narrow: source, public assets and
 * configuration remain watched, and no unrelated dot-directory is hidden.
 */
export const RUNTIME_WATCH_IGNORES = ['**/.locai/**'] as const;

export default defineConfig({
  // Mediation first: it must claim /alibaba-api before the SPA fallback does.
  plugins: [optionalPackagesPlugin(), alibabaMediationPlugin(), appEnvPlugin(), grokPwaPlugin(), react()],
  define: {
    __LOCAI_SOURCE__: JSON.stringify(BUILD_SOURCE),
    __PKG_VERSION__: JSON.stringify(PKG_VERSION),
  },
  optimizeDeps: {
    exclude: ['@huggingface/transformers'],
  },
  server: {
    // LocAI's origin is localhost:5173. IndexedDB is origin-scoped — a
    // different port is a different archive, which is why the Gallery looks
    // empty if this moves. Do not pin 8080 here. The hosted preview binds
    // 0.0.0.0:8080 via `npm run dev:sandbox` CLI flags, which override this.
    port: 5173,
    /* v6.8.8.13 s4. Cause: Vite answers a page on any other localhost port by default, so whatever else runs on this Mac's ports could call
       the launcher through /launcher as if it were LocAI. LocAI's own page needs none of that: it is served from here. */
    cors: false,
    /* v6.8.6.4 Gate 4 (DEP02 canaries): the dev server serves any file under the project root unless denied, and the
       provider keys with-app-env.mjs merges live in `.grok/app-env.json`, TAI's stores (memory, telemetry, probe
       outbox) in `.locai/`. Setting `deny` replaces Vite's defaults, so they are repeated first. Checked by
       scripts/vite-denied-files.test.mjs. */
    fs: {
      deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '.grok/**', '**/.grok/**', '.locai/**', '**/.locai/**'],
    },
    watch: {
      ignored: [...RUNTIME_WATCH_IGNORES],
    },
    proxy: PROXY_TABLE,
  },
  preview: {
    host: '127.0.0.1',
    port: 8081,
    strictPort: true,
    cors: false,
    /* v6.1.2 — THE SAME PROXY TABLE, OR PREVIEW IS A DEAD APP.
       `server.proxy` is dev only. `vite preview` serves the built bundle with
       no proxy at all, so every provider call and the launcher 404'd and the
       studio looked broken for reasons that had nothing to do with the build.
       One table, spread into both runtimes — the same rule the rest of the app
       follows about a fact living in one place. The audit's note that keys stay
       local "in dev and vite preview" is only true with this here. */
    proxy: PROXY_TABLE,
  },
})
