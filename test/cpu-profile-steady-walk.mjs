// Real CPU profile of steady-state walk mode using Chrome's CDP Profiler domain (the
// same kind of tool used for the earlier segment-build stall fix in baa4119), to find
// exactly which function/module actually burns the time per frame, instead of guessing.
import { chromium } from 'playwright-core';

const url = process.argv[2] ?? 'http://127.0.0.1:8137/';
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  args: ['--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage({ viewport: { width: 900, height: 500 } });
  await page.goto(url);
  await page.waitForFunction(() => !!window.__scene);
  await page.waitForTimeout(3000);

  const client = await page.context().newCDPSession(page);
  await client.send('Profiler.enable');
  await client.send('Profiler.setSamplingInterval', { interval: 200 }); // microseconds
  await client.send('Profiler.start');
  await page.waitForTimeout(8000); // sample ~8s of steady-state walking
  const { profile } = await client.send('Profiler.stop');

  // Aggregate self-time per function name (ignore (idle)/(program) V8 internals).
  const nodeById = new Map(profile.nodes.map(n => [n.id, n]));
  const selfTime = new Map(); // fn label -> total hit count
  const timeDeltas = profile.timeDeltas || [];
  const samples = profile.samples || [];
  for (let i = 0; i < samples.length; i++) {
    const node = nodeById.get(samples[i]);
    if (!node) continue;
    const cf = node.callFrame;
    const label = `${cf.functionName || '(anonymous)'} @ ${(cf.url || '').split('/').pop()}:${cf.lineNumber}`;
    selfTime.set(label, (selfTime.get(label) || 0) + (timeDeltas[i] || 0));
  }
  const sorted = [...selfTime.entries()].sort((a, b) => b[1] - a[1]).slice(0, 25);
  const total = [...selfTime.values()].reduce((a, b) => a + b, 0);
  console.log(`total sampled time: ${(total / 1000).toFixed(1)}ms across ${samples.length} samples`);
  for (const [label, us] of sorted) {
    console.log(`${(us / 1000).toFixed(2)}ms (${(100 * us / total).toFixed(1)}%)  ${label}`);
  }
} finally {
  await browser.close();
}
