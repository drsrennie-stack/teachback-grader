# FFmpeg.wasm wrapper (vendored)

These files are the unmodified ES module build of `@ffmpeg/ffmpeg` version 0.12.15 (MIT License, https://github.com/ffmpegwasm/ffmpeg.wasm).
They are kept in this folder because the FFmpeg worker must be served from the same site as the app.
The FFmpeg core itself (`@ffmpeg/core` 0.12.10) is downloaded from jsDelivr only when the backup audio extractor is needed.
