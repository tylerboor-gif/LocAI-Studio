export interface VideoSourceInfo { width: number; height: number; duration: number; resolution: string; aspectRatio: string; outputResolution: '480p' | '720p' }
export function deriveVideoSource(width: number, height: number, duration: number): VideoSourceInfo {
  if (![width, height, duration].every(n => Number.isFinite(n) && n > 0)) throw new Error('Source dimensions and duration could not be read.');
  const short = Math.min(width, height);
  const gcd = (a: number, b: number): number => b ? gcd(b, a % b) : a;
  const divisor = gcd(width, height);
  return { width, height, duration, resolution: `${short}p`, aspectRatio: `${width / divisor}:${height / divisor}`, outputResolution: short <= 480 ? '480p' : '720p' };
}
export function inspectVideoSource(url: string): Promise<VideoSourceInfo> {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video'); video.preload = 'metadata';
    const timer = setTimeout(() => done(new Error('Timed out reading source video metadata.')), 15000);
    function done(error?: Error) {
      clearTimeout(timer);
      try { if (error) reject(error); else resolve(deriveVideoSource(video.videoWidth, video.videoHeight, video.duration)); }
      catch (e) { reject(e); }
      video.onloadedmetadata = null; video.onerror = null; video.removeAttribute('src'); video.load();
    }
    video.onloadedmetadata = () => done(); video.onerror = () => done(new Error('Cannot inspect this source clip. Download it and drop the local file here.'));
    video.src = url.startsWith('https://vidgen.x.ai') ? url.replace('https://vidgen.x.ai', '/xai-cdn') : url;
  });
}
export async function localVideoDataUri(file: File): Promise<string> {
  if (!file.type.startsWith('video/')) throw new Error('Choose a video file.');
  return new Promise((resolve, reject) => {
    const reader = new FileReader(); reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Cannot read the video file.')); reader.readAsDataURL(file);
  });
}
