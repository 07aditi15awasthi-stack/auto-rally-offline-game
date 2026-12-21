# auto-rally-offline-game
A small auto-rickshaw racing game made with HTML, CSS and JavaScript. Play with keyboard or touch controls.

live demo: 
https://07aditi15awasthi-stack.github.io/auto-rally-offline-game/


## Features

- Keyboard and touch controls
- Gas, brake, and left-right steering
- A 3-lap race with a timer
- Coins, obstacles, and a shield power-up
- Your best time is saved in the browser
- Sound can be turned on or off
- Restart race button
- Offline play support

## Controls

**Keyboard:**

- `←` / `A` — steer left
- `→` / `D` — steer right
- `↑` / `W` — gas
- `↓` / `S` — brake

**Phone:** Tap the buttons on the screen.

## How to open the game

1. Download or clone the repository and open the project folder.
2. Open `index.html` in a browser.
3. Start the race and try the controls.

To check the service worker and offline caching, open the app through `localhost` or HTTPS. The service worker does not work when the page is opened directly using a `file://` address.

## Project files

- `index.html` — the game page and controls
- `style.css` — the game design
- `game.js` — driving, laps, coins, obstacles, and game logic
- `manifest.json` — app installation settings
- `service-worker.js` — offline support
- `icon.svg` — app icon

This is a learning project I made to practise HTML, CSS, and JavaScript. 
