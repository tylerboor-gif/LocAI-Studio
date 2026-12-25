import './utils/egressDoorInstall'   // v6.8.8.13 s1 (Gate 0.3): first, before anything can ask the network
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { CrashGuard } from './components/CrashGuard'
import { PreviewHostBridge } from './components/preview-host-bridge'
import './index.css'
import App from './App.tsx'
import { installLauncherCredential } from './utils/launcherCredential'
import { loadGalleryLock, startCaptureShield } from './utils/galleryLock'
import { startMacStore } from './utils/tai/macStore'
import { holdTia } from './utils/tai/home/windowHold'
import { installVaultDoor, startVault } from './utils/vaultClient'

installVaultDoor();   // v6.8.8.13 s3 (Gate B2): a request that carries LocAI Vault's mark for a key is made by LocAI Vault
void startVault();
installLauncherCredential();   // v6.8.6.3 Gate D0: the launcher requires the LocAI client credential on every route
// v6.8.7.1 D6: the Gallery is locked at start when a PIN is set, and locks before any TAI screen capture.
void loadGalleryLock();
startCaptureShield();

document.addEventListener('dragover', (e) => e.preventDefault(), { passive: false });
document.addEventListener('drop', (e) => e.preventDefault(), { passive: false });

// v6.8.7.3 D3: TAI's saved conversations and preferences live on the Mac. Attach that store (and copy the browser's
// once) before anything reads a preference; if the launcher does not answer in time, the browser copy is used.
// v6.8.8.13 s3 (Gate A2): and TIA comes back from TIA Home before anything of hers starts in this window (tai/home/windowHold.ts).
void Promise.allSettled([holdTia(), startMacStore().then(r => { if (!r.onMac && r.reason) console.warn(`[locai] ${r.reason}`); })]).finally(() => createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <PreviewHostBridge />
    <CrashGuard where="Application root">
      <App />
    </CrashGuard>
  </StrictMode>,
))
