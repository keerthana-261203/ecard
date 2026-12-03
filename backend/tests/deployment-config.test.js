import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const files=['../../package.json','../../frontend/package.json','../../backend/package.json','../../vercel.json'];
test('project manifests and Vercel config are valid JSON',()=>{for(const file of files)assert.doesNotThrow(()=>JSON.parse(readFileSync(new URL(file,import.meta.url))));});
test('Vercel static output and API rewrite precede the SPA fallback',()=>{const cfg=JSON.parse(readFileSync(new URL('../../vercel.json',import.meta.url)));assert.equal(cfg.outputDirectory,'frontend/dist');assert.match(cfg.rewrites[0].source,/^\/api/);assert.equal(cfg.rewrites.at(-1).destination,'/index.html');});
test('root package is configured for ESM API entry',()=>{const pkg=JSON.parse(readFileSync(new URL('../../package.json',import.meta.url)));assert.equal(pkg.type,'module');});
