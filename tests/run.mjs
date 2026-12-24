// Roda todos os testes de uma pasta (api ou app), dois por vez, e resume o resultado.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url)),
  kind = process.argv[2] || 'api',
  only = process.argv.slice(3);
const queue = fs.readdirSync(path.join(here, kind)).filter(f => f.endsWith('.mjs') && (!only.length || only.includes(f.slice(0, -4))));
let ok = 0,
  failed = 0;
const one = f =>
  new Promise(done => {
    let out = '';
    const t0 = Date.now(),
      p = spawn(process.execPath, [path.join(here, kind, f)], { cwd: path.join(here, '..'), detached: true });
    const kill = () => {
      try {
        process.kill(-p.pid, 'SIGKILL');
      } catch {}
    };
    const timer = setTimeout(() => {
      out += '\nTEMPO ESGOTADO';
      kill();
    }, 600_000);
    p.stdout.on('data', d => (out += d));
    p.stderr.on('data', d => (out += d));
    p.on('exit', code => {
      setTimeout(kill, 1500);
      clearTimeout(timer);
      const n = (out.match(/^\s*OK\b/gm) || []).length;
      ok += n;
      if (code) {
        failed++;
        console.log(
          `FALHOU ${f}\n${out
            .split('\n')
            .filter(l => !/^\s*OK\b/.test(l))
            .slice(0, 40)
            .join('\n')}`,
        );
      } else console.log(`ok ${f} (${n} verificações, ${((Date.now() - t0) / 1000).toFixed(1)} s)`);
      done();
    });
  });
await Promise.all(
  [0, 1].map(async () => {
    while (queue.length) await one(queue.shift());
  }),
);
console.log(`\n${ok} verificações certas, ${failed} arquivo(s) com falha`);
process.exit(failed ? 1 : 0);
