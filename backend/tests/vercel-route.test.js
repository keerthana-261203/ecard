import test from 'node:test';
import assert from 'node:assert/strict';
import {restoreRewrittenApiPath} from '../src/services/vercelRoute.js';
test('restores rewritten Express route and preserves ordinary query parameters',()=>{const req={url:'/api/index?__ecard_path=%2Fapi%2Fdirectory%2Fcard%2Fjane-doe&q=designer'};assert.equal(restoreRewrittenApiPath(req),true);assert.equal(req.url,'/api/directory/card/jane-doe?q=designer');});
test('does not accept a route outside the API namespace',()=>{const req={url:'/api/index?__ecard_path=%2Fprofile'};assert.equal(restoreRewrittenApiPath(req),false);assert.equal(req.url,'/api/index?__ecard_path=%2Fprofile');});
