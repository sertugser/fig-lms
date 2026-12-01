const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const root = path.resolve(__dirname, '../../..').replace(/\\/g, '/');
const { chromium } = require(`${root}/frontend/node_modules/playwright`);
const mp4 = require('./mp4');

const source = path.resolve(process.argv[2]);
const name = process.argv[3];
const seconds = Number(process.argv[4] ?? 12);
const width = Number(process.argv[5] ?? 1600);
const quantizer = Number(process.argv[6] ?? 28);
const rate = Number(process.argv[7] ?? 0.5);
if (!/^[a-z]+$/.test(name ?? '')) throw new Error('usage: web-video.js <source> <name> [seconds] [width] [quantizer] [playback rate]');
const height = Math.round((width * 9) / 16 / 2) * 2;
const FPS = 30;
const out = `${root}/frontend/public/showcase`;
fs.mkdirSync(out, { recursive: true });
const host = path.join(require('os').tmpdir(), `fig-web-video-${name}.html`);
fs.writeFileSync(host, '<!doctype html><video muted></video>');

(async () => {
  const browser = await chromium.launch({
    channel: 'chrome',
    args: ['--allow-file-access-from-files', '--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling'],
  });
  const page = await browser.newPage();
  page.setDefaultTimeout(60000);
  await page.goto(pathToFileURL(host).href);
  const duration = await page.evaluate(
    async ({ src, width, height, fps }) => {
      const video = document.querySelector('video');
      video.src = src;
      await new Promise((resolve, reject) => {
        video.onloadeddata = resolve;
        video.onerror = () => reject(new Error('cannot decode the source'));
      });
      const canvas = new OffscreenCanvas(width, height);
      const draw = canvas.getContext('2d');
      draw.imageSmoothingQuality = 'high';
      const state = { chunks: [], config: null, error: null };
      const encoder = new VideoEncoder({
        output: (chunk, meta) => {
          if (meta?.decoderConfig?.description) {
            const { description, colorSpace } = meta.decoderConfig;
            state.config = { description: [...new Uint8Array(description.buffer ?? description)], colorSpace: colorSpace?.toJSON?.() ?? colorSpace };
          }
          const data = new Uint8Array(chunk.byteLength);
          chunk.copyTo(data);
          let text = '';
          for (let i = 0; i < data.length; i += 32768) text += String.fromCharCode(...data.subarray(i, i + 32768));
          state.chunks.push({ data: btoa(text), key: chunk.type === 'key', timestamp: chunk.timestamp });
        },
        error: (e) => (state.error = e.message),
      });
      encoder.configure({ codec: 'avc1.640032', width, height, framerate: fps, avc: { format: 'avc' }, latencyMode: 'quality', bitrateMode: 'quantizer' });
      const base64 = (bytes) => {
        let text = '';
        for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768));
        return btoa(text);
      };
      window.job = {
        async run(total, quantizer, rate) {
          let next = 0;
          let repeated = 0;
          let poster = null;
          const put = async () => {
            const frame = new VideoFrame(canvas, { timestamp: Math.round((next * 1e6) / fps), duration: Math.round(1e6 / fps) });
            encoder.encode(frame, { keyFrame: next % (fps * 2) === 0, avc: { quantizer } });
            frame.close();
            if (next === 0) poster = await canvas.convertToBlob({ type: 'image/webp', quality: 0.86 });
            next++;
          };
          await new Promise((resolve) => (video.onseeked = resolve, (video.currentTime = 0)));
          draw.drawImage(video, 0, 0, width, height);
          await put();
          await new Promise((resolve, reject) => {
            let done = false;
            const finish = () => {
              if (done) return;
              done = true;
              video.pause();
              resolve();
            };
            const take = async (now, meta) => {
              if (done) return;
              const wanted = Math.min(total - 1, Math.floor(meta.mediaTime * fps + 0.01));
              if (wanted >= next) {
                draw.drawImage(video, 0, 0, width, height);
                repeated += wanted - next;
                while (next <= wanted) await put();
                if (encoder.encodeQueueSize > 12) {
                  video.pause();
                  while (encoder.encodeQueueSize > 4) await new Promise((r) => setTimeout(r, 5));
                  video.play();
                }
              }
              if (state.error) return reject(new Error(state.error));
              if (next >= total) return finish();
              video.requestVideoFrameCallback(take);
            };
            video.onended = finish;
            video.playbackRate = rate;
            video.requestVideoFrameCallback(take);
            video.play().catch(reject);
          });
          while (next < total) {
            repeated++;
            await put();
          }
          await encoder.flush();
          if (state.error) throw new Error(state.error);
          return { chunks: state.chunks, config: state.config, poster: base64(new Uint8Array(await poster.arrayBuffer())), repeated };
        },
      };
      return video.duration;
    },
    { src: pathToFileURL(source).href, width, height, fps: FPS },
  );
  const total = Math.round(Math.min(duration, seconds) * FPS);
  const end = await page.evaluate(([n, q, r]) => window.job.run(n, q, r), [total, quantizer, rate]);
  const samples = end.chunks.map((c) => ({ data: Buffer.from(c.data, 'base64'), key: c.key, timestamp: c.timestamp }));
  fs.writeFileSync(`${out}/${name}.mp4`, mp4({ width, height, fps: FPS, description: Buffer.from(end.config.description), colorSpace: end.config.colorSpace, samples }));
  fs.writeFileSync(`${out}/${name}.webp`, Buffer.from(end.poster, 'base64'));
  const size = (file) => `${file} ${(fs.statSync(`${out}/${file}`).size / 1048576).toFixed(2)} MB`;
  console.log(`${width}x${height} q${quantizer} frames ${samples.length}/${total} repeated ${end.repeated}`, size(`${name}.mp4`), size(`${name}.webp`));
  await browser.close();
  fs.unlinkSync(host);
})().catch((error) => {
  console.log('FAILED', error.message.slice(0, 700));
  process.exit(1);
});
