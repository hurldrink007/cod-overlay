# Stream Overlay (Electron + Socket.IO)

A desktop game-stream overlay: an Express + Socket.IO server pushes live updates to a transparent, always-on-top Electron window that sits over the game.

![Electron](https://img.shields.io/badge/Electron-26-47848F) ![Node](https://img.shields.io/badge/Node.js-Express-green) ![Socket.IO](https://img.shields.io/badge/Socket.IO-realtime-black)

## Run
```
npm install
node server.js      # starts the local server
npm start           # opens the overlay window
```
`main.js` sets up the transparent overlay window and keeps it rendering in the background. `server.js` serves `public/` and relays events over Socket.IO.
