import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

const targets = [
  {
    src: 'src/现代全平台社交与媒介渲染.js',
    json: 'scripts/酒馆助手脚本-现代全平台社交与媒介渲染 v3.1.2.json',
    expectedId: '86990ca9-e4f7-4834-a01f-d431b918d6ba',
    indent: 4
  },
  {
    src: 'src/网络身份悬浮窗.js',
    json: 'scripts/酒馆助手脚本-网络身份悬浮窗 v2.1.1.json',
    expectedId: '57adb2d5-34eb-41cc-aaf0-374e4db31cf3',
    indent: 2
  }
];

for (const t of targets) {
  const srcPath = path.join(root, t.src);
  const jsonPath = path.join(root, t.json);
  const code = fs.readFileSync(srcPath, 'utf8');
  new vm.Script(code, { filename: t.src });

  const tpl = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
  if (tpl.id !== t.expectedId) {
    throw new Error(`ID mismatch for ${t.json}: ${tpl.id} !== ${t.expectedId}`);
  }
  tpl.content = code;
  fs.writeFileSync(jsonPath, JSON.stringify(tpl, null, t.indent) + '\n', 'utf8');
  console.log(`[pack] ${t.src} -> ${t.json} (${code.split('\n').length} lines, ${Buffer.byteLength(code, 'utf8')} bytes)`);
}
