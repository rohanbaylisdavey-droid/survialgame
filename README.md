# Forest Survival

A browser-based first-person survival game built with HTML, CSS, JavaScript, and Three.js. The forest, plants, rocks, wildlife, and environmental ambience are generated locally in the game; Three.js is loaded from jsDelivr.

## Run locally

Because the game uses JavaScript modules, serve the repository over HTTP instead of opening `index.html` directly:

```sh
python3 -m http.server 8000
```

Open [http://localhost:8000](http://localhost:8000). An internet connection is needed to load Three.js from the CDN.

The static files can also be deployed directly to GitHub Pages or Netlify from the repository root.

## Controls and survival

- **W A S D** move, **mouse** look, **Space** jump, **Shift** sprint.
- Start with an axe in slot 1 and a pickaxe in slot 2. Aim at a tree or mineable rock and press **E** with the matching tool selected. Collect wood, stone, flint, berries, and raw meat by aiming at them and pressing **E**.
- Craft a flashlight with **2 flint and 1 wood** to unlock slot 3; press **F** to toggle it.
- **Escape** releases the mouse and pauses; click **Resume** to continue.
- Eat berries or cooked meat from the pack to restore hunger, health, and stamina; drink water to restore thirst.
- Craft and place a campfire with **5 wood, 3 stone, and 1 flint**. Interact with it to cook raw meat. Staying nearby slowly restores health.
- Hunger and thirst drain over time; health falls when either meter is empty.

The Settings menu adjusts mouse sensitivity and environmental audio. The day/night and rain cycles continue while playing.
