#!/usr/bin/env node
import { createInterface } from 'node:readline';
import { parseArgs } from 'node:util';
import { advertise, discover, hostMain, LEAVE_ACTION, TapisClient, type View } from '@tapisvert/tapis';
import { COLUMNS, connect4 } from './game.ts';
import { disc, render, type Scene } from './render.ts';

const TABLE = 'connect4';
const LOOKUP_MS = 2000;
const USAGE = `usage:
  connect4 host [options]   (--help lists them)
  connect4 play [host:port] [--name NAME] [--token TOKEN] [--auto]
                         (without an address, looks for a table on the network)`;

async function host(args: string[]): Promise<void> {
  const { host: h, table, values } = await hostMain(connect4, {
    id: TABLE,
    web: { title: 'Connect 4', module: new URL(import.meta.url.endsWith('.ts') ? './web.ts' : './web.js', import.meta.url) },
    args,
    extra: { once: { type: 'boolean', default: false } },
    extraHelp: '  --once          stop after one game',
  });
  await advertise(h).catch((e: Error) => console.error(`This host cannot be found by "connect4 play": ${e.message}`));
  let over = 0;
  table.watch('', (u) => {
    if (u.phase !== 'finished' || over === u.gameNumber) return;
    over = u.gameNumber;
    const o = u.outcome;
    console.log(o?.draw ? 'game over: draw' : `game over: ${disc(o?.winners[0] ?? -1)} wins`);
    if (values.once) setTimeout(() => h.close().then(() => process.exit(0)), 2000);
  });
}

function legalColumns(s: Scene): number[] {
  const top = s.board[s.board.length - 1];
  return Array.from({ length: COLUMNS }, (_, c) => c).filter((c) => top[c] === -1);
}

async function findTable(): Promise<{ address: string; id: string } | null> {
  const found = (await discover(LOOKUP_MS)).flatMap((h) =>
    h.tables.filter((t) => t.game === connect4.id).map((t) => ({ address: `${h.address}:${h.port}`, id: t.id })),
  );
  if (found.length === 1) return found[0];
  if (!found.length) console.error('No connect4 table found on this network. Give its address: connect4 play <host:port>');
  else console.error(`Several connect4 tables found:\n${found.map((f) => `  ${f.address}`).join('\n')}\nPick one: connect4 play <host:port>`);
  return null;
}

async function play(address: string, id: string, name: string, token: string, auto: boolean): Promise<number> {
  const client = new TapisClient(address, id);
  const me = await client.join(name, token);
  console.log(`seat ${me.seat} (${disc(me.seat)}). Rejoin with --token ${me.token}`);
  let view: View | null = null;
  let asked = -1;
  const rl = auto ? null : createInterface({ input: process.stdin, output: process.stdout });

  return new Promise((resolve) => {
    const finish = (code: number) => {
      stop();
      rl?.close();
      client.close();
      resolve(code);
    };
    const move = async (col: number) => {
      const v = view as View;
      const r = await client.act('drop', col, v.version).catch((e: Error) => ({ accepted: false, error: e.message }));
      if (!r.accepted) {
        console.log(`refused: ${r.error}`);
        asked = -1;
        prompt();
      }
    };
    const prompt = () => {
      const v = view;
      if (!v || v.phase !== 'playing' || asked === v.version) return;
      const s = v.global as unknown as Scene;
      if (s.turn !== me.seat) return;
      asked = v.version;
      if (auto) {
        const cols = legalColumns(s);
        setTimeout(() => void move(cols[Math.floor(Math.random() * cols.length)]), 20);
      } else {
        process.stdout.write(`your move (${disc(me.seat)}), column 1-${COLUMNS}: `);
      }
    };
    rl?.on('line', (line) => {
      const v = view;
      if (!v || v.phase !== 'playing' || (v.global as unknown as Scene).turn !== me.seat) return;
      const n = Number(line.trim());
      if (!Number.isInteger(n) || n < 1 || n > COLUMNS) {
        process.stdout.write(`column 1-${COLUMNS}: `);
        return;
      }
      void move(n - 1);
    });
    const stop = client.watch(
      (v) => {
        view = v;
        if (v.phase === 'waiting') {
          console.log(`waiting for players (${v.seats.length}/2)`);
          return;
        }
        const s = v.global as unknown as Scene;
        if (!auto) console.log('\n' + render(s));
        if (v.phase === 'finished') {
          if (auto) console.log(render(s));
          const o = v.outcome;
          console.log(o?.draw ? 'draw' : o?.winners[0] === me.seat ? 'you win' : 'you lose');
          console.log(`result ${o?.draw ? 'draw' : disc(o?.winners[0] ?? -1)} after version ${v.version}`);
          // Free the seat, or the others would play their next game against nobody.
          const done = () => finish(0);
          client.act(LEAVE_ACTION).then(done, done);
          return;
        }
        if (!auto && s.turn !== me.seat) console.log(`waiting for ${disc(s.turn)}`);
        prompt();
      },
      (e) => {
        console.error(`connection lost: ${e.message}`);
        finish(1);
      },
    );
  });
}

async function main(): Promise<void> {
  if (process.argv[2] === 'host') return host(process.argv.slice(3));
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      name: { type: 'string', default: '' },
      token: { type: 'string', default: '' },
      auto: { type: 'boolean', default: false },
    },
  });
  const [cmd, address] = positionals;
  if (cmd === 'play') {
    const table = address ? { address, id: TABLE } : await findTable();
    if (!table) process.exit(1);
    process.exit(await play(table.address, table.id, values.name as string, values.token as string, values.auto as boolean));
  }
  console.error(USAGE);
  process.exit(2);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
