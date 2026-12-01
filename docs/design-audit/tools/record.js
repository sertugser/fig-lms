const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../../..').replace(/\\/g, '/');
const { chromium } = require(`${root}/frontend/node_modules/playwright`);
const mp4 = require('./mp4');

const password = fs.readFileSync(`${root}/infra/.env`, 'utf8').match(/^SAMPLE_USER_PASSWORD=(.*)$/m)[1].trim();
const base = process.env.E2E_BASE_URL ?? 'http://localhost:8081';
const out = `${root}/docs/design-audit/video`;
const wanted = process.argv[2] ?? 'computer';
const FPS = 30;
fs.mkdirSync(out, { recursive: true });

const DEVICES = {
  computer: { file: 'computer-16inch', width: 3456, height: 2234, context: { viewport: { width: 1440, height: 931 }, deviceScaleFactor: 2.4 } },
  phone: { file: 'phone', width: 1572, height: 3408, context: { viewport: { width: 393, height: 852 }, deviceScaleFactor: 4, isMobile: true, hasTouch: true } },
};

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const between = (time, from, to) => ease(Math.min(1, Math.max(0, (time - from) / (to - from))));

async function addAssignment(name, days) {
  const day = 86400000;
  const response = await fetch(`${base}/api/assignment/courses/CS101/assignments`, {
    method: 'POST',
    headers: { Authorization: 'Basic ' + Buffer.from(`teacher1:${password}`).toString('base64'), 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name,
      intro: '',
      allowSubmissionsFrom: new Date(Date.now() - day).toISOString(),
      dueDate: new Date(Date.now() + days * day).toISOString(),
      cutoffDate: null,
      onlineTextEnabled: false,
      fileEnabled: true,
      maxFiles: 1,
      maxBytes: 0,
      submissionDrafts: false,
      requireStatement: false,
      maxGrade: 100,
      gradePass: 50,
      reopenMethod: 'MANUAL',
      maxAttempts: 1,
    }),
  });
  if (!response.ok) throw new Error(`${response.status} ${await response.text()}`);
}

async function encoder(browser, device) {
  const page = await browser.newPage();
  await page.goto(`${base}/login`);
  await page.evaluate(
    async ({ width, height, fps }) => {
      const canvas = new OffscreenCanvas(width, height);
      const draw = canvas.getContext('2d');
      const state = { chunks: [], config: null, error: null };
      const video = new VideoEncoder({
        output: (chunk, meta) => {
          if (meta?.decoderConfig?.description) {
            const { description, colorSpace } = meta.decoderConfig;
            state.config = { description: [...new Uint8Array(description.buffer ?? description)], colorSpace: colorSpace?.toJSON?.() ?? colorSpace };
          }
          const data = new Uint8Array(chunk.byteLength);
          chunk.copyTo(data);
          state.chunks.push({ data, key: chunk.type === 'key', timestamp: chunk.timestamp });
        },
        error: (e) => (state.error = e.message),
      });
      const settings = { codec: 'avc1.640034', width, height, framerate: fps, avc: { format: 'avc' }, latencyMode: 'quality', bitrateMode: 'quantizer' };
      if (!(await VideoEncoder.isConfigSupported(settings)).supported) throw new Error('constant quality encoding is not supported');
      video.configure(settings);
      const base64 = (bytes) => {
        let text = '';
        for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768));
        return btoa(text);
      };
      const arrow = new Path2D('M0 0V17.2L4.1 13.4L6.9 19.8L10 18.5L7.2 12.2H12.8Z');
      window.recorder = {
        async frame(image, index, pointer) {
          const bytes = Uint8Array.from(atob(image), (c) => c.charCodeAt(0));
          const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/jpeg' }));
          draw.imageSmoothingQuality = 'high';
          draw.drawImage(bitmap, 0, 0, width, height);
          bitmap.close();
          if (pointer?.arrow) {
            draw.save();
            draw.translate(pointer.x, pointer.y);
            draw.scale(pointer.scale, pointer.scale);
            draw.shadowColor = 'rgba(0,0,0,0.3)';
            draw.shadowBlur = 8;
            draw.shadowOffsetY = 3;
            draw.fillStyle = '#111';
            draw.fill(arrow);
            draw.shadowColor = 'transparent';
            draw.lineWidth = 1.4;
            draw.strokeStyle = '#fff';
            draw.stroke(arrow);
            draw.restore();
          }
          if (pointer?.tap !== undefined) {
            draw.beginPath();
            draw.arc(pointer.x, pointer.y, pointer.scale * (18 + 12 * pointer.tap), 0, Math.PI * 2);
            draw.fillStyle = `rgba(40,25,20,${0.28 * (1 - pointer.tap)})`;
            draw.fill();
          }
          const picture = new VideoFrame(canvas, { timestamp: Math.round((index * 1e6) / fps), duration: Math.round(1e6 / fps) });
          video.encode(picture, { keyFrame: index % fps === 0, avc: { quantizer: 17 } });
          picture.close();
          while (video.encodeQueueSize > 4) await new Promise((r) => setTimeout(r, 4));
          if (state.error) throw new Error(state.error);
        },
        take() {
          return state.chunks.splice(0).map((c) => ({ data: base64(c.data), key: c.key, timestamp: c.timestamp }));
        },
        async finish() {
          await video.flush();
          if (state.error) throw new Error(state.error);
          return state.config;
        },
      };
    },
    { ...device, fps: FPS },
  );
  return page;
}

(async () => {
  const device = DEVICES[wanted];
  await addAssignment('Assignment 2: Recursion', 6);
  await addAssignment('Assignment 3: Reading notes', 20);
  const browser = await chromium.launch({ channel: 'chrome' });
  const context = await browser.newContext({ baseURL: base, locale: 'en-GB', ...device.context });
  const page = await context.newPage();
  const problems = [];
  page.on('pageerror', (e) => problems.push(e.message));
  await page.goto('/login');
  await page.getByLabel('Username').fill('student1');
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Log in' }).click();
  await page.locator('a.course-link').first().waitFor();
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => document.fonts.ready);
  const phone = wanted === 'phone';
  if (phone)
    await page.evaluate(() => {
      document.querySelector('.topbar-inner').style.paddingTop = '62px';
      document.querySelector('.mainnav').style.bottom = '30px';
      document.querySelector('.page').style.paddingBottom = '160px';
    });
  const startAt = phone
    ? { x: device.context.viewport.width / 2, y: device.context.viewport.height * 0.6 }
    : { x: device.context.viewport.width * 0.76, y: device.context.viewport.height * 0.8 };
  await page.mouse.move(startAt.x, startAt.y);
  await page.waitForTimeout(900);

  const recorder = await encoder(browser, device);
  const samples = [];
  const scale = device.context.deviceScaleFactor;
  const size = device.context.viewport;
  const home = startAt;
  let cursor = { ...home };
  let index = 0;

  const drain = async () => {
    for (const chunk of await recorder.evaluate(() => window.recorder.take()))
      samples.push({ data: Buffer.from(chunk.data, 'base64'), key: chunk.key, timestamp: chunk.timestamp });
  };
  const capture = async (pointer) => {
    await page.evaluate((now) => {
      for (const animation of document.getAnimations()) {
        if (animation.recordedFrom === undefined) {
          animation.recordedFrom = now;
          animation.pause();
        }
        animation.currentTime = now - animation.recordedFrom;
      }
    }, (index * 1000) / FPS);
    const image = await page.screenshot({ type: 'jpeg', quality: 96, caret: 'hide' });
    await recorder.evaluate(([data, i, p]) => window.recorder.frame(data, i, p), [image.toString('base64'), index, pointer]);
    index++;
    if (index % 30 === 0) await drain();
  };

  const centre = async (locator) => {
    const box = await locator.boundingBox();
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };

  async function scene(seconds, { scroll, tap, move, ready }) {
    const frames = Math.round(seconds * FPS);
    const startScroll = await page.evaluate(() => scrollY);
    const from = { ...cursor };
    let target = null;
    let tapped = null;
    for (let f = 0; f < frames; f++) {
      const time = f / FPS;
      if (scroll) {
        if (scroll.to === undefined) {
          const box = await scroll.show().boundingBox();
          scroll.to = Math.max(0, startScroll + box.y + box.height / 2 - size.height * 0.55);
        }
        const reach = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
        const to = Math.min(scroll.to, reach);
        await page.evaluate((y) => scrollTo(0, y), startScroll + (to - startScroll) * between(time, scroll.at[0], scroll.at[1]));
      }
      if (!phone && (move || tap) && time >= (move ?? tap).from) {
        const plan = move ?? tap;
        if (!target) target = plan.to ?? (await centre(plan.locator()));
        const part = between(time, plan.from, plan.until ?? plan.at - 0.2);
        cursor = { x: from.x + (target.x - from.x) * part, y: from.y + (target.y - from.y) * part };
        await page.mouse.move(cursor.x, cursor.y);
      }
      let clickNow = false;
      if (tap && f === Math.round(tap.at * FPS)) {
        if (phone) {
          cursor = await centre(tap.locator());
          await page.mouse.move(cursor.x, cursor.y);
        }
        await page.mouse.down();
        tapped = f;
      }
      if (tap && f === Math.round(tap.at * FPS) + 5) clickNow = true;
      const pointer = phone
        ? tapped !== null && f - tapped < 10
          ? { x: cursor.x * scale, y: cursor.y * scale, scale, tap: (f - tapped) / 10 }
          : undefined
        : { x: cursor.x * scale, y: cursor.y * scale, scale: scale * 1.15, arrow: true };
      await capture(pointer);
      if (clickNow) {
        await page.mouse.up();
        await page.locator(ready).first().waitFor();
        await page.waitForLoadState('networkidle');
        await page.evaluate(() => scrollTo(0, 0));
        break;
      }
    }
  }

  const link = (name, within) => () => page.locator(within).getByRole('link', { name }).first();
  const nav = (name) => link(name, '.mainnav');

  if (phone) {
    const programming = link(/Introduction to Programming/, '.course-list');
    await scene(2.8, { scroll: { show: programming, at: [0.8, 1.8] }, tap: { at: 2.4, locator: programming }, ready: '.next-up' });
    const first = link('Assignment 1', '.page');
    await scene(3.2, { scroll: { show: first, at: [0.7, 2.1] }, tap: { at: 2.8, locator: first }, ready: '.now-big' });
    await scene(2.4, { scroll: { to: 160, at: [0.8, 1.6] }, tap: { at: 2.0, locator: nav('My study plan') }, ready: '.term-courses' });
    await scene(2.6, { scroll: { to: 620, at: [0.4, 1.9] }, tap: { at: 2.2, locator: nav('My courses') }, ready: 'a.course-link' });
  } else {
    await scene(2.8, { tap: { from: 0.9, at: 2.4, locator: link(/Introduction to Programming/, '.course-list') }, ready: '.next-up' });
    await scene(2.8, { tap: { from: 1.1, at: 2.4, locator: link('Grades', '.course-hero') }, ready: '[data-testid=user-report]' });
    await scene(2.4, { tap: { from: 0.9, at: 2.0, locator: nav('My study plan') }, ready: '.term-courses' });
    await scene(2.4, { scroll: { to: 200, at: [0.3, 1.3] }, tap: { from: 1.0, at: 2.0, locator: nav('My courses') }, ready: 'a.course-link' });
  }
  const total = 12 * FPS;
  const from = { ...cursor };
  const left = total - index;
  for (let f = 0; f < left; f++) {
    if (!phone) {
      const part = between(f / FPS, 0.1, Math.max(0.5, left / FPS - 0.3));
      cursor = { x: from.x + (home.x - from.x) * part, y: from.y + (home.y - from.y) * part };
      await page.mouse.move(cursor.x, cursor.y);
    }
    await capture(phone ? undefined : { x: cursor.x * scale, y: cursor.y * scale, scale: scale * 1.15, arrow: true });
  }

  const config = await recorder.evaluate(() => window.recorder.finish());
  await drain();
  const file = `${out}/${device.file}.mp4`;
  fs.writeFileSync(
    file,
    mp4({ width: device.width, height: device.height, fps: FPS, description: Buffer.from(config.description), colorSpace: config.colorSpace, samples }),
  );
  console.log(device.file, 'frames', index, 'samples', samples.length, 'MB', (fs.statSync(file).size / 1048576).toFixed(1), 'colour', JSON.stringify(config.colorSpace));
  console.log('page errors:', problems.length, problems.slice(0, 3));
  await browser.close();
})().catch((error) => {
  console.log('FAILED', error.message.slice(0, 900));
  process.exit(1);
});
