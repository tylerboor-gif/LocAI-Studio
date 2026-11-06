#!/usr/bin/env bash
# LocAI v6.8.6.3 Stage 2 checkpoint T — READ-ONLY Tailscale probe for the owner's Mac.
#
#   bash scripts/remote/tailscale-probe.sh            → prints a redacted JSON report; paste it back
#
# It only READS: `tailscale version`, `tailscale status --json`, `tailscale serve status --json`,
# `tailscale funnel status --json`, and whether anything listens on LocAI's ports. It never enables Serve or Funnel,
# never changes a setting, firewall rule or login, installs nothing and contacts nothing beyond the local Tailscale
# daemon. It prints no IP addresses, keys, node IDs or auth tokens. Device and tailnet names are reduced to their
# shape (for example "*.ts.net"); your login is reduced to its domain. Read the output before you share it.
set -uo pipefail

TS=""
for c in tailscale /Applications/Tailscale.app/Contents/MacOS/Tailscale /usr/local/bin/tailscale /opt/homebrew/bin/tailscale; do
  if command -v "$c" >/dev/null 2>&1 || [ -x "$c" ]; then TS="$c"; break; fi
done
command -v node >/dev/null 2>&1 || { echo '{"kind":"locai-tailscale-probe","error":"node not found (LocAI needs it anyway); nothing was checked"}'; exit 1; }

run() { "$TS" "$@" 2>&1; }
VERSION="$( [ -n "$TS" ] && run version | head -3 || echo '' )"
STATUS="$( [ -n "$TS" ] && run status --json || echo '' )"
SERVE="$( [ -n "$TS" ] && run serve status --json || echo '' )"
FUNNEL="$( [ -n "$TS" ] && run funnel status --json || echo '' )"
listening() { lsof -nP -iTCP:"$1" -sTCP:LISTEN 2>/dev/null | awk 'NR>1{print $9}' | sort -u | tr '\n' ' '; }
L5173="$(listening 5173)"; L8890="$(listening 8890)"; L8891="$(listening 8891)"

TS_PATH="$TS" VERSION="$VERSION" STATUS="$STATUS" SERVE="$SERVE" FUNNEL="$FUNNEL" L5173="$L5173" L8890="$L8890" L8891="$L8891" \
OS="$(sw_vers -productVersion 2>/dev/null || uname -sr)" node - <<'EOF'
const e = process.env, j = s => { try { return JSON.parse(s); } catch { return null; } };
const shape = n => !n ? null : String(n).replace(/\.$/, '').replace(/^[^.]+/, '<device>').replace(/\.[^.]+\.ts\.net$/, '.<tailnet>.ts.net');
const st = j(e.STATUS), serve = j(e.SERVE), funnel = j(e.FUNNEL);
const self = st?.Self ?? {}, users = st?.User ?? {}, me = users[String(self.UserID)] ?? null;
const peers = Object.values(st?.Peer ?? {});
const handlers = serve ? JSON.stringify(serve) : '';
const bindShape = s => !s ? 'nothing' : s.split(/\s+/).filter(Boolean).map(a => a.startsWith('127.0.0.1:') || a.startsWith('[::1]:') ? 'loopback' : a.startsWith('*:') ? 'ALL-INTERFACES' : 'other').join(',');
const report = {
  kind: 'locai-tailscale-probe', schema: 1, at: new Date().toISOString(), macOS: e.OS,
  cli: { found: !!e.TS_PATH, version: (e.VERSION || '').split('\n')[0] || null },
  daemon: { backendState: st?.BackendState ?? null, online: self.Online ?? null, tailscaleIPsPresent: Array.isArray(self.TailscaleIPs) && self.TailscaleIPs.length > 0 },
  identity: { loginDomain: me?.LoginName ? String(me.LoginName).split('@')[1] ?? '(no domain)' : null, selfTagged: Array.isArray(self.Tags) && self.Tags.length > 0 },
  magicDNS: { enabled: st?.CurrentTailnet?.MagicDNSEnabled ?? null, selfNameShape: shape(self.DNSName), suffixIsTsNet: /\.ts\.net\.?$/.test(String(self.DNSName ?? '')) },
  https: { certDomainsPresent: Array.isArray(st?.CertDomains) && st.CertDomains.length > 0 },
  peers: { count: peers.length, iOSOnline: peers.filter(p => /ios/i.test(String(p.OS)) && p.Online).length, iOSKnown: peers.filter(p => /ios/i.test(String(p.OS))).length },
  serve: { statusReadable: !!serve, configured: !!serve && Object.keys(serve).length > 0, hasHTTPSHandlers: /"HTTPS":true|:443/.test(handlers), proxiesToLoopback: /127\.0\.0\.1|localhost/.test(handlers), raw: serve ? null : (e.SERVE || '').slice(0, 160) },
  funnel: { statusReadable: !!funnel, anyFunnelOn: !!funnel && /"AllowFunnel":\{[^}]*true/.test(JSON.stringify(funnel)) },
  locaiPorts: { '5173 (Vite)': bindShape(e.L5173), '8890 (launcher)': bindShape(e.L8890), '8891 (Remote TAI, only while Remote access is on)': bindShape(e.L8891) },
  notes: [
    'Read-only: nothing was enabled or changed.',
    'Identity-header behaviour (whether Serve adds Tailscale-User-Login and strips a client-sent copy) cannot be read without serving something; LocAI does not rely on it (pairing credential required).',
  ],
};
console.log(JSON.stringify(report, null, 2));
EOF
