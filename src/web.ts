import type { GameModule, View } from '@tapisvert/tapis/web';
import { el } from '@tapisvert/tapis/web';
import { COLUMNS, ROWS } from './game.ts';
import type { Scene } from './render.ts';

// The board, for a phone and for the big screen. The whole column is the
// button, so a thumb does not have to hit a hole.
export const style = `
.c4 { flex: 1; min-height: 0; container-type: size; display: grid; place-items: center; padding: 8px; }
.c4-board { --s: min(calc((100cqw - 16px) / 7), calc((100cqh - 16px) / 7)); position: relative;
  display: grid; grid-template-columns: repeat(7, var(--s)); padding: 0; }
.c4-col { all: unset; box-sizing: border-box; display: grid; grid-template-rows: repeat(7, var(--s)); cursor: default; }
.c4-col:disabled { opacity: 1; }
.c4-col.can { cursor: pointer; }
.c4-col:focus-visible { outline: 3px solid var(--chalk); outline-offset: -3px; border-radius: 8px; }
.c4-aim { display: grid; place-items: center; opacity: 0; }
.c4-aim i { width: 72%; height: 72%; border-radius: 50%; }
/* Nobody drops a disc on the big screen, so the board gets that row. */
.screen-table .c4-board { --s: min(calc((100cqw - 16px) / 7), calc((100cqh - 16px) / 6)); }
.screen-table .c4-col { grid-template-rows: repeat(6, var(--s)); }
.screen-table .c4-aim { display: none; }
.c4-can .c4-col.can .c4-aim { opacity: .35; }
.c4-can .c4-col.can:active .c4-aim { opacity: 1; }
/* A finger leaves :hover behind on what it touched last. */
@media (hover: hover) { .c4-can .c4-col.can:hover .c4-aim { opacity: 1; } }
.c4-cell { background: var(--blue); display: grid; place-items: center; overflow: hidden; }
.c4-col:first-child .c4-cell:nth-child(2) { border-top-left-radius: 18%; }
.c4-col:last-child .c4-cell:nth-child(2) { border-top-right-radius: 18%; }
.c4-col:first-child .c4-cell:last-child { border-bottom-left-radius: 18%; }
.c4-col:last-child .c4-cell:last-child { border-bottom-right-radius: 18%; }
.c4-hole { width: 82%; height: 82%; border-radius: 50%; background: var(--felt-deep); display: grid; place-items: center; box-shadow: inset 0 3px 6px #0006; }
.c4-disc { width: 100%; height: 100%; border-radius: 50%; display: block; }
/* Two colours apart in brightness, and a ring on one, for colour-blind eyes. */
.c4-0 { background: var(--red); box-shadow: inset 0 0 0 calc(var(--s) * .07) #a92f2f; }
.c4-1 { background: var(--gold); box-shadow: inset 0 0 0 calc(var(--s) * .07) #d9a52e, inset 0 0 0 calc(var(--s) * .16) var(--gold), inset 0 0 0 calc(var(--s) * .2) #b9861a; }
.c4-drop { animation: c4-drop .38s cubic-bezier(.5, 0, .9, .6); }
@keyframes c4-drop { from { transform: translateY(calc(var(--s) * var(--from) * -1)); } }
.c4-cell.falling { overflow: visible; z-index: 1; }
.c4-last .c4-hole { outline: calc(var(--s) * .04) solid var(--chalk); }
.c4-win .c4-hole { outline: calc(var(--s) * .08) solid #fff; animation: c4-win .7s ease-in-out infinite alternate; }
@keyframes c4-win { to { transform: scale(.88); } }
.c4-dim .c4-cell:not(.c4-win) .c4-disc { opacity: .45; }
.c4-say { flex: none; text-align: center; padding: 6px 12px 10px; font-weight: 600; min-height: 2.4em; }
.c4-you { margin-left: 1.2em; font-weight: 400; } .c4-you i { margin: 0 0 0 .3em !important; }
.c4-say i { display: inline-block; width: 1em; height: 1em; border-radius: 50%; vertical-align: -.15em; margin-right: .4em; --s: 1em; }
`;

export const mount: GameModule['mount'] = (root, table) => {
  const board = el('div', { class: 'c4-board' });
  const say = el('p', { class: 'c4-say' });
  root.append(el('div', { class: 'c4' }, board), say);

  let busy = false;
  const drop = async (col: number) => {
    if (busy) return;
    busy = true;
    await table.act('drop', col);
    busy = false;
  };

  const cells: HTMLElement[][] = Array.from({ length: ROWS }, () => []);
  const columns = Array.from({ length: COLUMNS }, (_, c) => {
    const col = el('button', { class: 'c4-col', onclick: () => void drop(c), 'aria-label': `Column ${c + 1}` });
    col.append(el('span', { class: 'c4-aim' }, el('i')));
    for (let r = ROWS - 1; r >= 0; r--) {
      const cell = el('span', { class: 'c4-cell' }, el('span', { class: 'c4-hole' }));
      cells[r][c] = cell;
      col.append(cell);
    }
    board.append(col);
    return col;
  });

  let shown: number[][] = Array.from({ length: ROWS }, () => new Array<number>(COLUMNS).fill(-1));
  let first = true;

  return {
    update(v: View) {
      const s = v.global as unknown as Scene;
      const mine = v.phase === 'playing' && v.seat === s.turn;
      const win = new Set(s.line.map((p) => `${p.row},${p.col}`));
      board.classList.toggle('c4-can', mine);
      board.classList.toggle('c4-dim', win.size > 0);
      s.board.forEach((row, r) =>
        row.forEach((seat, c) => {
          const cell = cells[r][c];
          if (seat !== shown[r][c]) {
            const disc = el('span', { class: `c4-disc c4-${seat}` });
            // Only animate the move just made, not a board seen for the first time.
            if (!first && s.last?.row === r && s.last.col === c) {
              disc.classList.add('c4-drop');
              disc.style.setProperty('--from', String(ROWS - r));
              cell.classList.add('falling');
              disc.addEventListener('animationend', () => cell.classList.remove('falling'));
            }
            (cell.firstElementChild as HTMLElement).replaceChildren(...(seat < 0 ? [] : [disc]));
          }
          cell.classList.toggle('c4-last', s.last?.row === r && s.last.col === c && !win.size);
          cell.classList.toggle('c4-win', win.has(`${r},${c}`));
        }),
      );
      shown = s.board;
      first = false;
      columns.forEach((col, c) => {
        const can = mine && s.board[ROWS - 1][c] < 0;
        col.disabled = !can;
        col.classList.toggle('can', can);
        (col.querySelector('.c4-aim i') as HTMLElement).className = `c4-${s.turn}`;
      });
      if (v.phase !== 'playing') say.replaceChildren();
      else {
        const other = v.seats[s.turn];
        const who = mine ? 'Your turn: tap a column' : `${other?.name ?? '?'} is ${other?.connected ? 'thinking' : 'away'}`;
        say.replaceChildren(el('i', { class: `c4-${s.turn}` }), who);
        if (!mine && v.seat !== null) say.append(el('span', { class: 'c4-you' }, 'You are ', el('i', { class: `c4-${v.seat}` })));
      }
    },
  };
};

export const active: GameModule['active'] = (v) => [(v.global as unknown as Scene).turn];
