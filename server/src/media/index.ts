import type { MediaFacade } from "./contract.js";
import { LocalEditorialPackService } from "./fcpxml.js";
import { LocalFfmpegService } from "./ffmpeg.js";
import { LocalImageAdapter } from "./providers/image.js";
import { LocalTextAdapter } from "./providers/text.js";
import { LocalTtsAdapter } from "./providers/tts.js";
import { LocalVideoAdapter } from "./providers/video/index.js";
import { LocalMediaStore } from "./store.js";

export * from "./contract.js";
export {
  LocalMediaStore,
  downloadSafeUrl,
  isPublicIpAddress,
  normalizeRelativeMediaPath,
} from "./store.js";
export { LocalFfmpegService, buildMinimalWav, buildSolidPng } from "./ffmpeg.js";
export { LocalEditorialPackService, fcpxmlTime, srtTimecode } from "./fcpxml.js";
export { LocalTextAdapter } from "./providers/text.js";
export { LocalImageAdapter } from "./providers/image.js";
export { LocalTtsAdapter } from "./providers/tts.js";
export { LocalVideoAdapter } from "./providers/video/index.js";

export function createMediaFacade(dataDir: string): MediaFacade {
  const store = new LocalMediaStore(dataDir);
  const ffmpeg = new LocalFfmpegService(store);
  const editorialPack = new LocalEditorialPackService(store);
  const text = new LocalTextAdapter();
  const image = new LocalImageAdapter(store, ffmpeg);
  const video = new LocalVideoAdapter(store, ffmpeg);
  const tts = new LocalTtsAdapter(store, ffmpeg);

  return {
    store,
    text,
    image,
    video,
    tts,
    ffmpeg,
    editorialPack,
  };
}
