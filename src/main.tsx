import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { CrashGuard } from './components/CrashGuard'
import { PreviewHostBridge } from './components/preview-host-bridge'
import './index.css'
import App from './App.tsx'
import { installLauncherCredential } from './utils/launcherCredential'
import { loadGalleryLock, startCaptureShield } from './utils/galleryLock'

installLauncherCredential();   // v6.8.6.3 Gate D0: the launcher requires the LocAI client credential on every route
// v6.8.7.1 D6: the Gallery is locked at start when a PIN is set, and locks before any TAI screen capture.
void loadGalleryLock();
startCaptureShield();

document.addEventListener('dragover', (e) => e.preventDefault(), { passive: false });
document.addEventListener('drop', (e) => e.preventDefault(), { passive: false });

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <PreviewHostBridge />
    <CrashGuard where="Application root">
      <App />
    </CrashGuard>
  </StrictMode>,
)
