# connect4

Connect 4 on two phones, with an optional tablet or TV as the table. It runs
on the [tapis](https://github.com/tapisvert/tapis) engine.

![Two phones and a tablet in the middle of a game](docs/screenshot.png)

## Play

One computer runs the game. It needs [Node.js](https://nodejs.org) 22.18 or
later and [git](https://git-scm.com). In a terminal:

```
git clone https://github.com/tapisvert/connect4.git
cd connect4
npm install
npm start
```

It prints a QR code and an address like `http://192.168.1.20:8080/`, and stops
with Ctrl-C. Each
player scans the code, or types the address into the phone's browser, enters a
name and plays. Everybody has to be on the same network as the computer. If a
phone cannot open the page, allow Node through the computer's firewall, and
check that the phone is not on a guest wifi.

- To show the board on a tablet or a TV, open the menu there and choose "Use
  this device as the table".
- A phone that locks or loses the wifi gets its seat back when the page is
  opened again. "Move my seat to another device" in the menu is for one whose
  battery is about to go.
- If the computer is stopped in the middle of a game, `npm start` goes on with
  it. `npm start -- --new` does not.
- To try both sides on one computer, open `/?as=1` and `/?as=2` in two tabs.
- `npm start -- --web-port 9000` picks another port.

## In a terminal

```
node dist/src/cli.js play --name Ann
```

It joins the table on your network, when there is exactly one. With several, or
where the network doesn't let it find one, give the address:
`play 192.168.1.20:7474`.

Moves are column numbers, 1 to 7. `play` prints a seat token; pass it back
with `--token` to rejoin the same seat after a disconnect. `--auto` plays
random legal moves.

## The code

The rules are [`src/game.ts`](src/game.ts): one `drop` action, a global
scene, no secrets. The browser side is [`src/web.ts`](src/web.ts). Any gRPC client speaking
[`tapis.proto`](https://github.com/tapisvert/tapis/blob/main/proto/tapis.proto)
can play it.

`npm test` runs the rules and a game between two terminal clients.
`npx playwright install chromium` once, then `npm run test:browser`, plays one
in real browsers.

MIT licensed.
