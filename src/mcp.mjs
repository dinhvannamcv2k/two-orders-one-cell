// A small, single-session JSON-RPC client for the local, stdio-only Knolo MCP server.
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { once } from 'node:events';
import assert from 'node:assert/strict';

export async function withReader(serverPath, config, env, use) {
  const child = spawn(process.execPath, [serverPath, '--config', config], {
    env, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true,
  });
  const channel = createInterface({ input: child.stdout, crlfDelay: Infinity });
  const pending = new Map();
  let n = 0, diagnostic = '';
  child.stderr.setEncoding('utf8');
  child.stderr.on('data', s => { diagnostic = (diagnostic + s).slice(-1200); });
  function fail(err) {
    for (const item of pending.values()) { clearTimeout(item.timer); item.reject(err); }
    pending.clear();
  }
  child.on('error', fail);
  child.stdin.on('error', fail);
  child.on('exit', code => fail(new Error('Local MCP exited with ' + code + ' ' + diagnostic)));
  channel.on('line', line => {
    try {
      const msg = JSON.parse(line);
      if (!pending.has(msg.id)) return;
      const wait = pending.get(msg.id);
      clearTimeout(wait.timer); pending.delete(msg.id);
      if (msg.error) wait.reject(new Error(msg.error.message)); else wait.resolve(msg.result);
    } catch (err) { fail(err); }
  });
  function send(msg) { child.stdin.write(JSON.stringify({ jsonrpc: '2.0', ...msg }) + '\n'); }
  function rpc(method, params = {}) {
    assert.equal(child.exitCode, null, diagnostic);
    const id = ++n;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pending.delete(id); reject(new Error('Timeout in ' + method + ' ' + diagnostic));
      }, 15000);
      pending.set(id, { resolve, reject, timer });
      send({ id, method, params });
    });
  }
  try {
    const welcome = await rpc('initialize', {
      protocolVersion: '2025-11-25', capabilities: {},
      clientInfo: { name: 'order-intake-demo', version: '1.0.0' },
    });
    assert.ok(welcome.capabilities.tools);
    send({ method: 'notifications/initialized' });
    const names = (await rpc('tools/list')).tools.map(t => t.name).sort();
    assert.deepEqual(names, ['knolo_get', 'knolo_search', 'knolo_status', 'knolo_verify']);
    async function call(name, args = {}) {
      assert.ok(names.includes(name));
      const r = await rpc('tools/call', { name, arguments: args });
      assert.ok(!r.isError, r.content?.[0]?.text ?? name);
      assert.ok(r.structuredContent, name);
      return r.structuredContent;
    }
    return await use(call);
  } finally {
    child.stdin.end();
    if (child.exitCode === null && child.signalCode === null) {
      const stop = setTimeout(() => { if (child.exitCode === null) child.kill(); }, 2500);
      try { await once(child, 'close'); } finally { clearTimeout(stop); }
    }
    channel.close();
  }
}
