// يشغّل كل البنشماركات ويكتب النتايج في bench/results.json
// تشغيل: npm run bench
import { spawn, execFileSync } from 'node:child_process';
import { writeFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const run = (args, env = {}) => JSON.parse(execFileSync('node', args, { cwd: root, env: { ...process.env, ...env }, encoding: 'utf8' }).trim().split('\n').pop());
const size = (dir) => readdirSync(dir).reduce((a, f) => { const p = join(dir, f); const s = statSync(p); return a + (s.isDirectory() ? (f === '_dev' ? 0 : size(p)) : s.size); }, 0);

const results = { date: new Date().toISOString() };
console.log('• فهم الكلام…');
results.parser = run(['bench/parser-bench.mjs', '--json'], { TZ: 'Africa/Cairo' });
console.log('• الصوت (محرك سليم / محرك بيعلّق / محرك ميت)…');
results.voice = {};
for (const m of ['lifevoice', 'broken', 'broken-silent']) results.voice[m] = run(['bench/voice-sim.mjs', '--mock', m, '--n', '40', '--json']);
console.log('• الواجهة (3 مرات، بناخد المتوسط)…');
const srv = spawn('npx', ['http-server', 'www', '-p', '5199', '-s', '-c-1'], { cwd: root, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 1500));
try {
  const runs = [0, 1, 2].map(() => run(['bench/ui-audit.cjs', 'http://localhost:5199', '--json']));
  const avg = (k) => Math.round((runs.reduce((a, r) => a + r[k], 0) / runs.length) * 10) / 10;
  results.ui = { ...runs[0], avgRenderMs: avg('avgRenderMs'), maxRenderMs: avg('maxRenderMs') };
  console.log('• السلاسة (معالج أبطأ 4 مرات)…');
  const sm = [0, 1].map(() => run(['bench/smooth.cjs', 'http://localhost:5199']));
  results.smooth = { avgFps: Math.round((sm[0].avgFps + sm[1].avgFps) / 2), jankyFrames: (sm[0].jankyFrames + sm[1].jankyFrames) / 2, worstFrameMs: Math.max(sm[0].worstFrameMs, sm[1].worstFrameMs) };
} finally { srv.kill(); }
results.sizeKB = Math.round(size(join(root, 'www')) / 1024);
writeFileSync(join(root, 'bench/results.json'), JSON.stringify(results, null, 2) + '\n');
console.log(JSON.stringify(results, null, 2));
process.exit(0);
