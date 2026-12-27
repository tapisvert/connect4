import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import * as tapis from '@tapisvert/tapis';
import { connect4 } from '../src/game.ts';
import { run } from './cli.ts';

// A channel of this file's own: e2e.test.ts has a host open at the same time.
process.env.TAPIS_DISCOVERY_CHANNEL = String(20000 + (process.pid % 10000));

// Starts `connect4 host` and resolves to its port once it has printed it.
async function host(t: TestContext): Promise<number> {
  const home = mkdtempSync(join(tmpdir(), 'connect4-'));
  const h = run(['host', '--port', '0', '--web-port', '0', '--once'], { TAPIS_HOME: home });
  t.after(async () => {
    h.p.kill('SIGKILL');
    await h.done;
    rmSync(home, { recursive: true, force: true });
  });
  for (let i = 0; i < 1200; i++) {
    const port = /gRPC clients: port (\d+)/.exec(h.out())?.[1];
    if (port) return Number(port);
    await new Promise((r) => setTimeout(r, 25));
  }
  throw new Error(`host never reported its port:\n${h.out()}`);
}

// A discoverable host whose only table is some other game.
async function otherGame(t: TestContext): Promise<void> {
  const h = new tapis.Host();
  t.after(() => h.close());
  h.add(new tapis.Table({ ...connect4, id: 'other' }, { id: 'other' }));
  await h.listen('0.0.0.0:0');
  // Can be a plain import once package-lock.json has a tapis with discovery.
  const { advertise } = tapis as unknown as { advertise(host: tapis.Host): Promise<{ stop(): Promise<void> }> };
  const ad = await advertise(h);
  t.after(() => ad.stop());
}

// Plays to the end, or for 20 s: a player alone at a table waits for another.
async function play(...address: string[]): Promise<{ code: number; out: string }> {
  const player = run(['play', ...address, '--auto']);
  const late = setTimeout(() => player.p.kill('SIGKILL'), 20_000);
  const result = await player.done;
  clearTimeout(late);
  return result;
}

async function twoPlay(...address: string[]): Promise<void> {
  for (const { code, out } of await Promise.all([play(...address), play(...address)])) {
    assert.equal(code, 0, out);
    assert.match(out, /^result /m);
  }
}

test('play without an address joins the one connect4 table there is', async (t) => {
  await host(t);
  await twoPlay();
});

test('play without an address exits 1 and says how to give one when there is no table', async () => {
  const { code, out } = await play();
  assert.equal(code, 1, out);
  assert.match(out, /host:port/i);
});

test('with two tables, play exits 1 and lists them, and joins the one it is given', async (t) => {
  const ports = [await host(t), await host(t)];
  const { code, out } = await play();
  assert.equal(code, 1, out);
  for (const port of ports) assert.match(out, new RegExp(`\\d+\\.\\d+\\.\\d+\\.\\d+:${port}\\b`));
  await twoPlay(`127.0.0.1:${ports[1]}`);
});

test('play without an address passes over a table of another game', async (t) => {
  await otherGame(t);
  await host(t);
  await twoPlay();
});
