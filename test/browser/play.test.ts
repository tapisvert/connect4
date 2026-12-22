import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { serveGame } from '@tapisvert/tapis';
import { type Browser, type BrowserContext, chromium, type Page } from 'playwright';
import { connect4 } from '../../src/game.ts';

let browser: Browser;
before(async () => {
  browser = await chromium.launch();
});
after(() => browser.close());

const PHONES = [
  { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  { viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true },
];

async function drop(page: Page, column: number): Promise<void> {
  await page.waitForSelector('.c4-can');
  await page.locator('.c4-col').nth(column - 1).tap();
  await page.waitForSelector('.c4-board:not(.c4-can)');
}

test('two phones and a tablet play, one phone is killed and rejoins, then a rematch', async () => {
  const { host, table, webPort } = await serveGame(connect4, {
    id: 'connect4',
    web: { title: 'Connect 4', module: new URL('../../src/web.ts', import.meta.url) },
    bind: '127.0.0.1',
    port: 0,
    webPort: 0,
    print: () => {},
  });
  const url = `http://127.0.0.1:${webPort}/`;
  const errors: string[] = [];
  const open = async (context: BrowserContext, address = url) => {
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(address);
    return page;
  };
  try {
    const [ca, cb] = await Promise.all(PHONES.map((p) => browser.newContext(p)));
    const tablet = await open(await browser.newContext({ viewport: { width: 1280, height: 800 } }), `${url}t/connect4/table`);
    let a = await open(ca);
    const b = await open(cb);
    for (const [page, name] of [[a, 'Ann'], [b, 'Bob']] as const) {
      await page.fill('input[name=name]', name);
      await page.tap('.join button');
    }
    // The whole board is on the screen, on the small phone too.
    await b.waitForSelector('.c4-board');
    const box = await b.locator('.c4-board').boundingBox();
    assert.ok(box && box.x >= 0 && box.x + box.width <= 320 && box.y + box.height <= 568, JSON.stringify(box));

    await drop(a, 4);
    await drop(b, 4);
    await drop(a, 3);
    await a.close();
    await b.waitForSelector('.seat.away');
    await drop(b, 4);
    a = await open(ca);
    await a.waitForSelector('.c4-can');
    assert.equal(await a.locator('.c4-disc').count(), 4, 'the board came back as it was');
    await drop(a, 5);
    await drop(b, 6);
    await drop(a, 2);
    await a.waitForSelector('text=You win!');
    await b.waitForSelector('text=Ann wins');
    await tablet.waitForSelector('text=Ann wins');
    assert.equal(await tablet.locator('.c4-win').count(), 4);

    await b.tap('text=Play again');
    await b.waitForSelector('.c4-can');
    assert.equal((table.store?.game as { turn: number }).turn, 1, 'Bob starts the second game');
    assert.deepEqual(errors, []);
  } finally {
    for (const c of browser.contexts()) await c.close();
    await host.close();
  }
});
