import { type ChildProcess, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const CLI = fileURLToPath(new URL('../src/cli.ts', import.meta.url));

// Runs the command as a process of its own, with extra environment variables.
export function run(args: string[], env: Record<string, string> = {}): { p: ChildProcess; done: Promise<{ code: number; out: string }>; out: () => string } {
  const p = spawn(process.execPath, [CLI, ...args], { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, ...env } });
  let out = '';
  p.stdout.on('data', (d) => (out += d));
  p.stderr.on('data', (d) => (out += d));
  const done = new Promise<{ code: number; out: string }>((resolve) => p.on('close', (code) => resolve({ code: code ?? -1, out })));
  return { p, done, out: () => out };
}
