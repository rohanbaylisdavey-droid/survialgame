# Forest Survival

A browser-based first-person survival game built with HTML, CSS, JavaScript, and Three.js. The forest, cabin, plants, rocks, wildlife, and environmental ambience are generated locally in the game; Three.js is loaded from jsDelivr.

## Run locally

Because the game uses JavaScript modules, serve the repository over HTTP instead of opening `index.html` directly:

```sh
python3 -m http.server 8000
```

Open [http://localhost:8000](http://localhost:8000). An internet connection is needed to load Three.js from the CDN.

The static files can also be deployed directly to GitHub Pages or Netlify from the repository root.

## Controls and survival

- **W A S D** move, **mouse** look, **Space** jump, **Shift** sprint.
- Aim at a resource and press **E** to chop trees with the axe, mine rocks with the pickaxe, or collect fallen wood, pebbles, and berries. Press **E** near the pond to gather water.
- **Escape** releases the mouse and pauses; click **Resume** to continue.
- Eat berries and drink water from the pack to restore hunger and thirst.
- Craft one campfire with **4 wood** and **3 stones**. Staying near it slowly restores health.
- Hunger and thirst drain over time; health falls when either meter is empty.

The Settings menu adjusts mouse sensitivity and environmental audio. The day/night and rain cycles continue while playing.
