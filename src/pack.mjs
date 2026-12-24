// Build and verify only the six declared learning notes. The receiver gets a separate directory.
import { execFileSync } from 'node:child_process';
import { copyFileSync, constants, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import assert from 'node:assert/strict';
import { root, json, digestFile, recordedReport } from './report.mjs';
import { queryFor, rules, sourceFor } from './rules.mjs';
import { withReader } from './mcp.mjs';

const [mode, target] = process.argv.slice(2);
assert.ok(['build','verify'].includes(mode), 'Use build or verify');
const fresh = mode === 'build';
const scratch = mkdtempSync(join(tmpdir(), 'intake-evidence-'));
const path = target ? resolve(target) : fresh ? join(scratch, 'proof') : join(root, 'proof');
const cliPath = (name, bin) => join(root, 'node_modules', '@knolo', name, 'bin', bin + '.mjs');
const binary = {
  box: cliPath('box', 'knolo-box'), cli: cliPath('cli', 'knolo'), mcp: cliPath('mcp', 'knolo-mcp'),
};
for (const [name, pin] of Object.entries(json(join(root, 'package.json')).dependencies)) {
  const pkg = json(join(root, 'node_modules', name, 'package.json'));
  assert.equal(pkg.version, pin, name);
}
function safeEnv(name) {
  const home = join(scratch, name);
  mkdirSync(home);
  const env = { HOME: home, USERPROFILE: home, GROK_HOME: join(home,'grok'), NO_COLOR: '1', DO_NOT_TRACK: '1' };
  for (const key of ['SystemRoot','WINDIR','COMSPEC','PATHEXT','SystemDrive','TMP','TEMP','TMPDIR']) {
    if (process.env[key]) env[key] = process.env[key];
  }
  return env;
}
const publisher = safeEnv('publisher');
const receiver = safeEnv('receiver');
const create = (name, value) => writeFileSync(name, JSON.stringify(value, null, 2) + '\n', { flag: 'wx' });
const copy = (src, dst) => copyFileSync(src, dst, constants.COPYFILE_EXCL);
const run = (which, ...args) => {
  const stdout = execFileSync(process.execPath,[binary[which], ...args],
    { encoding: 'utf8', cwd: scratch, timeout: 30000, env: which === 'box' ? publisher : receiver, windowsHide: true });
  return JSON.parse(stdout);
};
const command = (...args) => run('cli',...args);
const skillRoot = join(root, 'skills');
function stockSources() {
  assert.equal(lstatSync(skillRoot).isDirectory(), true);
  assert.deepEqual(readdirSync(skillRoot).sort(), rules.map(r => r.folder).sort());
  for (const r of rules) {
    const dir = join(skillRoot, r.folder);
    assert.ok(lstatSync(dir).isDirectory());
    assert.deepEqual(readdirSync(dir), ['SKILL.md']);
    const file = join(root, sourceFor(r));
    assert.ok(lstatSync(file).isFile());
    const note = readFileSync(file, 'utf8').trim();
    assert.ok(note.startsWith('# ' + r.title) && note.includes('Rule ID ' + r.code + '.'));
  }
}
function build() {
  assert.ok(!existsSync(path), 'Choose a fresh output directory. The existing evidence is preserved.');
  const cfg = join(scratch, 'box.json'), staging = join(scratch, 'publisher-image');
  create(cfg,{
    output: staging, grokHome: publisher.GROK_HOME, agents: ['publisher'], agentId: 'publisher', autoRebuild: false,
    scopes: { files:{roots:[]}, memory:{roots:[]}, transcripts:{roots:[]}, skills:{roots:[skillRoot]} },
  });
  const stages = run('box','build','--config',cfg);
  assert.equal(stages.length, 1);
  assert.ok(stages[0].pinMatches && stages[0].id === 'skills' && stages[0].stale === false);
  const inventory = json(join(staging,'pins.json'));
  assert.deepEqual(Object.keys(inventory.scopes), ['skills']);
  assert.deepEqual(inventory.skipped, []);
  const exp = run('box','export','--config',cfg,'--scope','skills','--out',join(scratch,'export'),'--license','Apache-2.0');
  assert.ok(exp.ok && !exp.findings.length && !exp.overrides.length && exp.images.length === 1);
  const { scope, sha256, stateRoot, chunks } = exp.images[0];
  assert.equal(scope,'skills');
  assert.equal(chunks,rules.length);
  assert.equal(sha256,inventory.scopes.skills.sha256);
  assert.equal(stateRoot,inventory.scopes.skills.stateRoot);
  mkdirSync(path);
  mkdirSync(join(path,'receipts'));
  copy(join(scratch,'export','skills.v5'),join(path,'skills.v5'));
  copy(join(staging,'policy.json'),join(path,'policy.json'));
  create(join(path,'pin.json'),{sha256,stateRoot,scope,chunks});
}
function checkPolicy(policy) {
  assert.equal(policy.default,'deny');
  assert.equal(policy.version,1);
  assert.equal(policy.rules.length,2);
  assert.deepEqual(policy.rules.map(r => r.action).sort(),['query','read']);
  for (const r of policy.rules) assert.deepEqual(r,{effect:'allow',action:r.action,principal:'box:reader',kind:'chunk'});
}
function bind() {
  const pin = json(join(path,'pin.json'));
  assert.match(pin.sha256,/^[a-f0-9]{64}$/u);
  assert.match(pin.stateRoot,/^sha256-[a-f0-9]{64}$/u);
  assert.equal(pin.chunks, rules.length);
  assert.equal(pin.scope,'skills');
  const dest = join(scratch,'inbox');
  mkdirSync(dest);
  for (const file of ['skills.v5','policy.json']) {
    assert.ok(lstatSync(join(path,file)).isFile());
    copy(join(path,file),join(dest,file));
  }
  const image = join(dest,'skills.v5');
  const policyPath = join(dest,'policy.json');
  checkPolicy(json(policyPath));
  assert.equal(digestFile(image),pin.sha256);
  const config = join(dest,'local.json');
  const mounted = command('mount','add','sha256:' + pin.sha256,'--path',image,'--policy',policyPath,
    '--config',config,'--id','intake','--agent','receiver','--audit-dir',join(scratch,'read-audit'));
  assert.ok(mounted.ok && mounted.principal === 'box:reader');
  assert.equal(mounted.stateRoot, pin.stateRoot);
  assert.equal(mounted.sha256,pin.sha256);
  const cfg = json(config);
  assert.equal(cfg.mounts.length, 1);
  assert.deepEqual(cfg.mounts[0].agents,['receiver']);
  assert.equal(cfg.agentId,'receiver');
  return { config, image, pin };
}
async function lookup({config, pin}) {
  return withReader(binary.mcp, config, receiver, async call => {
    const { mounts } = await call('knolo_status');
    assert.equal(mounts.length, 1);
    assert.equal(mounts[0].stateRoot, pin.stateRoot);
    assert.equal(mounts[0].status, 'ready');
    const { results } = await call('knolo_verify', {imageId:'intake'});
    assert.equal(results.length,1);
    assert.ok(results[0].valid && results[0].byteSha256 === pin.sha256 && results[0].stateRoot === pin.stateRoot);
    const hits = new Map();
    for (const r of rules) {
      const match = await call('knolo_search', {query:queryFor(r),imageIds:['intake'],limit:3});
      assert.equal(match.hits.length,1,r.code);
      assert.equal(match.receipts.length,1);
      const hit = match.hits[0];
      const {imageId,objectId,stateRoot} = hit;
      assert.equal(imageId, 'intake');
      assert.equal(stateRoot, pin.stateRoot);
      assert.equal(hit.match,'all');
      assert.equal(hit.receiptId,match.receipts[0].receiptId);
      const read = await call('knolo_get',{imageId,objectId,stateRoot});
      const source = sourceFor(r);
      const body = readFileSync(join(root,source),'utf8').replaceAll('\r\n','\n').trim();
      assert.ok(read.content.startsWith('source: ' + source + '\n'));
      assert.equal(read.content.slice(read.content.indexOf('\n\n') + 2).trim(),body,r.code);
      assert.ok(read.content.includes(r.watch));
      hits.set(r.code,hit);
    }
    assert.equal(new Set([...hits.values()].map(h => h.objectId)).size,rules.length);
    return hits;
  });
}
function receipts({config, image, pin}, hits) {
  for (const r of rules) {
    const hit = hits.get(r.code);
    const name = join(path,'receipts',r.code), file = name + '.json';
    if (fresh) {
      const res = command('receipt','export',hit.receiptId,'--config',config,'--out',file,'--redact');
      assert.ok(res.ok && res.redactedCaller);
    }
    const data = json(file);
    assert.ok(data.redacted.caller);
    assert.equal(data.receipt.query,queryFor(r));
    assert.equal(data.receipt.match,'all');
    assert.equal(data.receipt.hitCount,1);
    assert.equal(data.receipt.imageId,'intake');
    assert.deepEqual(data.policy, json(join(path,'policy.json')));
    assert.deepEqual(data.receipt.returned.map(x => x.objectId),[hit.objectId]);
    assert.equal(data.receipt.queryResult.planRoot,hit.planRoot);
    assert.equal(data.receipt.queryResult.resultRoot,hit.resultRoot);
    const verified = command('receipt','verify',file,'--pack',image);
    const cited = command('receipt','cite',file,'--pack',image);
    assert.ok(verified.ok && verified.decision === 'allow' && verified.redactedCaller);
    assert.equal(verified.byteSha256,pin.sha256);
    assert.equal(verified.stateRoot,pin.stateRoot);
    assert.equal(verified.receiptId,data.receipt.receiptId);
    assert.equal(cited.bundleSha256,'sha256-' + digestFile(file));
    for (const [key,val] of [['verify',verified],['cite',cited]]) {
      const output = name + '.' + key + '.json';
      if (fresh) create(output,val);
      else assert.deepEqual(json(output),val);
    }
    console.log('OK',r.code,r.title,'| one source | verify + cite');
  }
}
stockSources();
if (fresh) build();
const mounted = bind();
const hits = await lookup(mounted);
receipts(mounted,hits);
const result = recordedReport(path);
const reportFile = join(path,'decisions.json');
if (fresh) create(reportFile,result);
else assert.deepEqual(result,json(reportFile));
console.log('Portable evidence checked for',rules.length,'rules and',result.scenarios.length,'scenarios.');
console.log(JSON.stringify(mounted.pin, null, 2));
if (fresh) console.log('Fresh proof folder',path);
