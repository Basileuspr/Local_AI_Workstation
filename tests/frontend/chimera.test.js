import { createRequire } from 'node:module';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const require = createRequire(import.meta.url);
const { CHIMERA_ENTRY, chimeraResponse } = require('../../electron/chimera');
const { trustedUrl, appAsset } = require('../../electron/security');
const { allowAudioPermission } = require('../../electron/audioPermissions');
let documents, root;
beforeEach(() => {
  documents = mkdtempSync(path.join(os.tmpdir(), 'law-chimera-'));
  root = path.join(documents, 'Chimera', 'app', 'dist');
});
afterEach(() => rmSync(documents, { recursive: true, force: true }));

it('serves the local instrument with its own origin, policy, adapter and WebAssembly type', async () => {
  mkdirSync(path.join(root, 'assets'), { recursive: true });
  writeFileSync(path.join(root, 'index.html'), '<body><div id="root"></div></body>');
  writeFileSync(path.join(root, 'assets', 'chimera-demo.wasm'), 'test');
  expect(trustedUrl(CHIMERA_ENTRY)).toBe(false);
  expect(() => appAsset(root, CHIMERA_ENTRY)).toThrow();
  const entry = await chimeraResponse(CHIMERA_ENTRY, documents);
  expect(await entry.text()).toContain('src="/workstation.js"');
  const policy = entry.headers.get('content-security-policy');
  expect(policy).toContain("connect-src 'self';");
  expect(policy).toContain('frame-ancestors app://local');
  expect(policy).not.toContain('127.0.0.1');
  const wasm = await chimeraResponse('app://chimera/assets/chimera-demo.wasm', documents);
  expect(wasm.headers.get('content-type')).toBe('application/wasm');
  expect(await wasm.text()).toBe('test');
});

it('excludes other origins, source maps, arbitrary data and paths outside the build', async () => {
  mkdirSync(path.join(root, 'assets'), { recursive: true });
  writeFileSync(path.join(root, 'assets', 'index.js.map'), 'private');
  writeFileSync(path.join(root, '..', 'other.js'), 'private');
  for (const url of ['app://local/index.html', 'app://chimera:81/index.html', 'app://user@chimera/index.html',
    'app://chimera/assets/index.js.map', 'app://chimera/data/other.txt', 'app://chimera/../other.js',
    'app://chimera/assets/%2e%2e%2fother.js', 'app://chimera/index.html?show=test']) {
    expect((await chimeraResponse(url, documents)).status, url).toBe(404);
  }
});

it('can report a missing build even before the installation folder exists', async () => {
  const entry = await chimeraResponse(CHIMERA_ENTRY, documents);
  expect(await entry.text()).toContain('CHIMERA unavailable');
  expect((await chimeraResponse('app://chimera/workstation.js', documents)).status).toBe(200);
});

it('keeps fullscreen and media permission out of the instrument frame', () => {
  const main = { getURL: () => 'app://local/index.html' };
  const request = (permission, url, isMainFrame) => allowAudioPermission(main, permission,
    { requestingUrl: url, isMainFrame, mediaTypes: ['audio'] }, main);
  expect(request('fullscreen', main.getURL(), true)).toBe(true);
  expect(request('fullscreen', main.getURL(), false)).toBe(false);
  expect(request('fullscreen', CHIMERA_ENTRY, true)).toBe(false);
  expect(request('media', CHIMERA_ENTRY, false)).toBe(false);
});

it('applies the parent mix to speaker output only and suspends the existing engine when hidden', async () => {
  const origin = 'app://local', parent = { postMessage: vi.fn() };
  const ctx = { destination: {}, resume: vi.fn(async () => {}), suspend: vi.fn(async () => {}) };
  const output = { context: ctx, gain: {}, connect: vi.fn() };
  ctx.createGain = () => output;
  const master = { disconnect: vi.fn(), connect: vi.fn(() => output) };
  let receive, mount, start;
  const script = await chimeraResponse('app://chimera/workstation.js', documents);
  vm.runInNewContext(await script.text(), {
    parent, location: { ancestorOrigins: [origin] }, document: { getElementById: () => ({}) },
    MutationObserver: class { constructor(fn) { mount = fn; } observe() {} disconnect() {} },
    window: {
      addEventListener: (_, fn) => { receive = fn; },
      __chimeraEngine: { ctx, master, onReady: fn => { start = fn; } },
    },
  });
  mount();
  expect(parent.postMessage).toHaveBeenCalledWith('chimera:ready', origin);
  const mix = { source: parent, origin, data: { type: 'chimera:mix', active: true, volume: 0.35 } };
  receive(mix);
  expect(ctx.resume).not.toHaveBeenCalled();
  start();
  expect(master.disconnect).toHaveBeenCalledWith(ctx.destination);
  expect(output.connect).toHaveBeenCalledWith(ctx.destination);
  expect(output.gain.value).toBe(0.35);
  const pause = { ...mix, data: { ...mix.data, active: false } };
  receive({ ...pause, origin: 'app://other' });
  receive({ ...pause, source: {} });
  expect(ctx.suspend).not.toHaveBeenCalled();
  receive(pause);
  expect(ctx.suspend).toHaveBeenCalledOnce();
  expect(output.gain.value).toBe(0);
  receive(mix);
  expect(output.gain.value).toBe(0.35);
  expect(ctx.resume).toHaveBeenCalledTimes(2);
});
