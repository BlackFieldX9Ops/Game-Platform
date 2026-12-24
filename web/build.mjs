// Junta as partes do app em uma página só (o app Android guarda e troca a interface como um arquivo único).
//   web/src/index.html   esqueleto          web/src/css/*.css   estilos, na ordem do nome
//   web/src/js/*.js      código por área    web/public/*        copiado como está
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { transform } from 'esbuild';

const web = path.dirname(fileURLToPath(import.meta.url)),
  src = path.join(web, 'src'),
  out = path.join(web, 'dist');
const cfg = JSON.parse(fs.readFileSync(path.join(web, 'config.json'), 'utf8'));
const server = process.env.SERVER_URL ?? cfg.server,
  build = process.env.BUILD || '',
  repo = process.env.GITHUB_REPOSITORY || cfg.repo;
const [owner, name] = repo.split('/'),
  site = process.env.WEB_URL || `https://${owner.toLowerCase()}.github.io/${name}`;
const read = f => fs.readFileSync(path.join(src, f), 'utf8');
const parts = dir =>
  fs
    .readdirSync(path.join(src, dir))
    .sort()
    .map(f => read(`${dir}/${f}`))
    .join('\n');
const js = async code =>
  (
    await transform(code, {
      loader: 'js',
      minifyWhitespace: true,
      minifySyntax: true,
      target: 'chrome80',
      charset: 'utf8',
      legalComments: 'none',
    })
  ).code
    .trim()
    .replace(/<\/script/gi, '<\\/script');
const css = async code => (await transform(code, { loader: 'css', minify: true, target: 'chrome80', charset: 'utf8' })).code.trim();

let html = read('index.html');
const put = (mark, text) => {
  if (!html.includes(mark)) throw new Error('marca ausente: ' + mark);
  html = html.replace(mark, () => text);
};
put('/*@ota*/', await js(read('ota.js')));
put('/*@splash*/', await js(read('splash.js')));
put('/*@css*/', await css(parts('css')));
const app = await js(`(function(){'use strict';\n${parts('js')}\n})();`);
html = html.replace(/<script>\s*\(function\(\)\{\s*'use strict';\s*\/\*@js\*\/\s*\}\)\(\);\s*<\/script>/, () => `<script>${app}</script>`);
if (html.includes('/*@js*/')) throw new Error('código do app não entrou na página');
const meta = (n, v) => put(`<meta name="${n}" content="">`, `<meta name="${n}" content="${v}">`);
meta('gp-server', server);
meta('gp-web', site);
// A versão da interface é o resumo do conteúdo: mudou qualquer linha, muda a versão.
const version = crypto.createHash('sha256').update(html).digest('hex').slice(0, 12);
meta('gp-ui', version);
html = html.replace(/<meta name="gp-repo" content="[^"]*">/, `<meta name="gp-repo" content="${repo}">`);

fs.rmSync(out, { recursive: true, force: true });
fs.cpSync(path.join(web, 'public'), out, { recursive: true });
// app.html é a interface que os aparelhos baixam; index.html é a mesma página, com o número do APK quando é gerada para o Android.
fs.writeFileSync(path.join(out, 'app.html'), html);
fs.writeFileSync(
  path.join(out, 'index.html'),
  build ? html.replace('<meta name="gp-build" content="">', `<meta name="gp-build" content="${build}">`) : html,
);
const bytes = Buffer.from(html);
fs.writeFileSync(
  path.join(out, 'ui.json'),
  JSON.stringify({ version, sha256: crypto.createHash('sha256').update(bytes).digest('hex'), size: bytes.length, file: 'app.html' }),
);
console.log(`Interface ${version} · ${(bytes.length / 1024).toFixed(0)} KB · servidor ${server || '(mesmo endereço)'}`);
