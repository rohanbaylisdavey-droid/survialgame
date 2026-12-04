import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';

const gameRoot = document.querySelector('#game');
const mainMenu = document.querySelector('#main-menu');
const pauseScreen = document.querySelector('#pause-screen');
const worldMap = document.querySelector('#world-map');
const mapCanvas = document.querySelector('#map-canvas');
const mapContext = mapCanvas.getContext('2d');
const compassRose = document.querySelector('#compass-rose');
const continueButton = document.querySelector('#continue-button');
const hud = document.querySelector('#game-hud');
const dayAnnouncement = document.querySelector('#day-announcement');
const dayAnnouncementDay = document.querySelector('#day-announcement-day');
const dayAnnouncementInfo = document.querySelector('#day-announcement-info');
const settingsPanel = document.querySelector('#settings-panel');
const instructionsPanel = document.querySelector('#instructions-panel');
const playButton = document.querySelector('#play-button');
const sensitivityInput = document.querySelector('#sensitivity');
const soundToggle = document.querySelector('#sound-toggle');
const toast = document.querySelector('#toast');
const backpackMenu = document.querySelector('#backpack-menu');
const taskMenu = document.querySelector('#task-menu');

const scene = new THREE.Scene();
const dayColor = new THREE.Color(0x9ab8bd);
const nightColor = new THREE.Color(0x18263a);
scene.background = dayColor.clone();
scene.fog = new THREE.Fog(dayColor.clone(), 28, 145);

const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.1, 500);
camera.position.set(0, 1.7, 9);
camera.rotation.order = 'YXZ';

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.6));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
gameRoot.appendChild(renderer.domElement);

const clock = new THREE.Clock();
const DAY_DURATION = 210;
const NIGHT_DURATION = 120;
const LIGHT_TRANSITION_DURATION = 18;
const SAVE_KEY = 'forest-survival-save-v1';
const SAVE_VERSION = 1;
const WORLD_SEED_MAX = 2147483647;
const MAP_WORLD_RADIUS = 210;
const MAP_CELL_SIZE = 4;
const MAP_GRID_SIZE = MAP_WORLD_RADIUS * 2 / MAP_CELL_SIZE;
const keys = new Set();
const pickups = [];
const mapFeatures = [];
const interactiveMeshes = [];
const resourceTargets = [];
const colliders = [];
const swayingTrees = [];
const deer = [];
const wolves = [];
const foxes = [];
const rabbits = [];
const birds = [];
const inventory = { wood: 0, stone: 0, berries: 0, water: 0, flint: 0, meat: 0, cookedMeat: 0, flashlight: 0 };
const buildingInventory = {};
const buildings = [];
const buildingPieces = [
    { type: 'foundation', name: 'Foundation', wood: 8, stone: 4, hotkey: '1' },
    { type: 'wall', name: 'Wall', wood: 5, stone: 1, hotkey: '2' },
    { type: 'doorframe', name: 'Door frame', wood: 4, stone: 0, hotkey: '3' },
    { type: 'door', name: 'Door', wood: 3, stone: 1, hotkey: '4' },
    { type: 'window', name: 'Window', wood: 4, stone: 0, flint: 1, hotkey: '5' },
    { type: 'roof', name: 'Roof', wood: 6, stone: 2, hotkey: '6' },
    { type: 'stairs', name: 'Stairs', wood: 5, stone: 2, hotkey: '7' },
    { type: 'fencePost', name: 'Fence post', wood: 2, stone: 0, hotkey: '8' },
    { type: 'fenceSection', name: 'Fence section', wood: 3, stone: 0, hotkey: '9' },
    { type: 'gate', name: 'Gate', wood: 4, stone: 1, hotkey: '0' }
];
for (const piece of buildingPieces) buildingInventory[piece.type] = 0;
const survival = { health: 100, hunger: 100, thirst: 100, stamina: 100 };
const player = { x: 0, z: 9, eyeHeight: 1.7, verticalVelocity: 0, grounded: true };
const settings = { sensitivity: 1, soundEnabled: true };
let yaw = 0;
let pitch = 0;
let elapsed = 0;
let gameStarted = false;
let toastTimeout;
let dayAnnouncementTimeout;
let dayAnnouncementHideTimeout;
let lastHintUpdate = 0;
let audioContext;
let ambienceGain;
let rainGain;
let windSource;
let campfire;
let campfireLight;
let campfireTarget;
let campfireCollider;
let lastFireSound = 0;
let toolAssembly;
let swingProgress = 1;
let lookedAtTarget = null;
let lookedAtDistance = Infinity;
let selectedSlot = 0;
let openMenu = null;
let canCookAtCampfire = false;
let buildMode = false;
let selectedBuildType = null;
let buildRotation = 0;
let buildPreview = null;
let buildPreviewPlacement = null;
let nextBuildingId = 0;
let deerGroups = [];
let wolfPacks = [];
let worldSeed = 0;
let basePickupCount = 0;
let exploredMap = new Uint8Array(MAP_GRID_SIZE * MAP_GRID_SIZE);
let lastExploredAt = 0;
let lastSaveError = '';
let flashlightOn = false;
let flashlightLight;
const interactionRaycaster = new THREE.Raycaster();
const screenCenter = new THREE.Vector2(0, 0);

const materials = {
    ground: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 }),
    bark: new THREE.MeshStandardMaterial({ color: 0x59402a, roughness: 0.96 }),
    barkLight: new THREE.MeshStandardMaterial({ color: 0x765638, roughness: 0.93 }),
    leaves: [
        new THREE.MeshStandardMaterial({ color: 0x28543a, roughness: 0.95 }),
        new THREE.MeshStandardMaterial({ color: 0x376548, roughness: 0.95 }),
        new THREE.MeshStandardMaterial({ color: 0x466b49, roughness: 0.95 })
    ],
    rock: new THREE.MeshStandardMaterial({ color: 0x77796f, roughness: 1 }),
    woodPickup: new THREE.MeshStandardMaterial({ color: 0x987044, roughness: 0.9 }),
    berry: new THREE.MeshStandardMaterial({ color: 0x822f42, roughness: 0.62 })
};

function makeGroundTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const context = canvas.getContext('2d');
    context.fillStyle = '#59684a';
    context.fillRect(0, 0, canvas.width, canvas.height);

    for (let i = 0; i < 1800; i++) {
        const shade = Math.floor(52 + Math.random() * 48);
        context.fillStyle = `rgba(${shade - 14}, ${shade}, ${shade - 23}, ${Math.random() * 0.34})`;
        context.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 3, 1 + Math.random() * 2);
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(28, 28);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return texture;
}

materials.ground.map = makeGroundTexture();
materials.ground.color.set(0xc9d2b7);

const hemisphereLight = new THREE.HemisphereLight(0xdce9e5, 0x38402b, 1.25);
scene.add(hemisphereLight);

const sunlight = new THREE.DirectionalLight(0xffedce, 2.4);
sunlight.position.set(-45, 70, 30);
sunlight.castShadow = true;
sunlight.shadow.mapSize.set(1024, 1024);
sunlight.shadow.camera.left = -48;
sunlight.shadow.camera.right = 48;
sunlight.shadow.camera.top = 48;
sunlight.shadow.camera.bottom = -48;
sunlight.shadow.camera.near = 1;
sunlight.shadow.camera.far = 150;
sunlight.shadow.bias = -0.0004;
sunlight.shadow.normalBias = 0.035;
scene.add(sunlight);

const ground = new THREE.Mesh(new THREE.PlaneGeometry(420, 420), materials.ground);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

function createTree(x, z, scale = 1) {
    const tree = new THREE.Group();
    tree.position.set(x, 0, z);
    tree.scale.setScalar(scale);

    const trunkHeight = 4.3 + Math.random() * 1.5;
    const trunkMaterial = materials.bark.clone();
    const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.48, trunkHeight, 7),
        trunkMaterial
    );
    trunk.position.y = trunkHeight / 2;
    trunk.castShadow = true;
    tree.add(trunk);

    const foliageMaterial = materials.leaves[Math.floor(Math.random() * materials.leaves.length)].clone();
    const meshes = [trunk];
    for (let tier = 0; tier < 2; tier++) {
        const height = 4.2 + tier * 1.6;
        const crown = new THREE.Mesh(
            new THREE.ConeGeometry(2.6 - tier * 0.55, 5, 7),
            foliageMaterial
        );
        crown.position.set((Math.random() - 0.5) * 0.25, height, (Math.random() - 0.5) * 0.25);
        crown.rotation.y = Math.random() * Math.PI;
        crown.castShadow = true;
        tree.add(crown);
        meshes.push(crown);
    }

    scene.add(tree);
    const collider = { x, z, radius: 0.9 * scale, active: true };
    colliders.push(collider);
    const target = {
        kind: 'tree',
        node: tree,
        x,
        z,
        scale,
        health: 5,
        maxHealth: 5,
        reward: 8 + Math.floor(Math.random() * 5),
        active: true,
        fallingTime: null,
        fallDirection: 1,
        state: 'standing',
        collider,
        stump: null,
        materials: [trunkMaterial, foliageMaterial],
        baseColors: [trunkMaterial.color.clone(), foliageMaterial.color.clone()],
        meshes
    };
    meshes.forEach(mesh => {
        mesh.userData.resourceTarget = target;
        interactiveMeshes.push(mesh);
    });
    resourceTargets.push(target);
    swayingTrees.push({ tree, phase: Math.random() * Math.PI * 2, target });
}

function createBush(x, z, scale = 1) {
    const bush = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.9, 1),
        materials.leaves[Math.floor(Math.random() * materials.leaves.length)]
    );
    bush.position.set(x, 0.75 * scale, z);
    bush.scale.set(scale * 1.25, scale * 0.8, scale);
    bush.castShadow = true;
    scene.add(bush);
}

function createRock(x, z, scale = 1) {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.65, 0), materials.rock);
    rock.scale.set(scale * (0.9 + Math.random() * 0.5), scale * (0.7 + Math.random() * 0.5), scale);
    rock.position.set(x, 0.65 * rock.scale.y, z);
    rock.rotation.y = Math.random() * Math.PI;
    rock.castShadow = true;
    rock.receiveShadow = true;
    scene.add(rock);
    colliders.push({ x, z, radius: 0.9 * scale, active: true });
    mapFeatures.push({ kind: 'rock', x, z });
}

function createMineableRock(x, z, size = 'medium') {
    const group = new THREE.Group();
    const baseMaterial = materials.rock.clone();
    const meshes = [];

    for (let i = 0; i < (size === 'large' ? 3 : 2); i++) {
        const mesh = new THREE.Mesh(
            new THREE.DodecahedronGeometry(size === 'large' ? 0.82 : 0.68, 1),
            baseMaterial
        );
        const radius = size === 'large' ? 0.82 : 0.68;
        const verticalScale = 0.78 + Math.random() * 0.28;
        mesh.position.set(
            (i - 1) * (size === 'large' ? 0.65 : 0.48),
            radius * verticalScale + (i === 1 ? 0.2 : 0),
            i === 1 ? 0.18 : -0.08
        );
        mesh.scale.set(1, verticalScale, 0.9 + Math.random() * 0.2);
        mesh.rotation.y = Math.random() * Math.PI;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        group.add(mesh);
        meshes.push(mesh);
    }

    group.position.set(x, 0, z);
    scene.add(group);
    const collider = { x, z, radius: size === 'large' ? 1.45 : 1, active: true };
    colliders.push(collider);

    const target = {
        kind: 'rock',
        size,
        node: group,
        x,
        z,
        health: size === 'large' ? 9 : 4,
        maxHealth: size === 'large' ? 9 : 4,
        reward: size === 'large' ? 15 + Math.floor(Math.random() * 11) : 5,
        active: true,
        breakingTime: null,
        collider,
        material: baseMaterial,
        baseColor: baseMaterial.color.clone(),
        meshes
    };
    meshes.forEach(mesh => {
        mesh.userData.resourceTarget = target;
        interactiveMeshes.push(mesh);
    });
    resourceTargets.push(target);
}

function createPond() {
    const water = new THREE.Mesh(
        new THREE.CircleGeometry(7, 32),
        new THREE.MeshStandardMaterial({
            color: 0x467c83,
            roughness: 0.28,
            metalness: 0.08,
            transparent: true,
            opacity: 0.9
        })
    );
    water.rotation.x = -Math.PI / 2;
    water.position.set(25, 0.04, 8);
    scene.add(water);

    const shore = new THREE.Mesh(
        new THREE.RingGeometry(7, 8.5, 32),
        new THREE.MeshStandardMaterial({ color: 0x867b5e, roughness: 1, side: THREE.DoubleSide })
    );
    shore.rotation.x = -Math.PI / 2;
    shore.position.set(25, 0.025, 8);
    scene.add(shore);
}

function createGrass() {
    const bladeGeometry = new THREE.ConeGeometry(0.055, 0.42, 3);
    bladeGeometry.translate(0, 0.21, 0);
    const grassMaterial = new THREE.MeshStandardMaterial({ color: 0x708052, roughness: 1 });
    const grass = new THREE.InstancedMesh(bladeGeometry, grassMaterial, 3300);
    grass.receiveShadow = true;
    const dummy = new THREE.Object3D();

    for (let i = 0; i < 3300; i++) {
        const x = (Math.random() - 0.5) * 340;
        const z = (Math.random() - 0.5) * 340;
        if (Math.abs(x) < 5 && z > 8 && z < 40) {
            dummy.position.set(x + 14, 0, z);
        } else {
            dummy.position.set(x, 0, z);
        }
        dummy.rotation.set(0, Math.random() * Math.PI, (Math.random() - 0.5) * 0.2);
        dummy.scale.setScalar(0.55 + Math.random() * 0.9);
        dummy.updateMatrix();
        grass.setMatrixAt(i, dummy.matrix);
    }

    scene.add(grass);
}

function createWorld() {
    createGrass();
    createPond();

    for (let i = 0; i < 250; i++) {
        let x;
        let z;
        do {
            x = (Math.random() - 0.5) * 320;
            z = (Math.random() - 0.5) * 320;
        } while (
            (Math.abs(x) < 8 && z > 3 && z < 34) ||
            (x > 14 && x < 36 && z > -4 && z < 20)
        );
        createTree(x, z, 0.75 + Math.random() * 0.8);
    }

    for (let i = 0; i < 86; i++) {
        createBush((Math.random() - 0.5) * 300, (Math.random() - 0.5) * 300, 0.65 + Math.random() * 0.75);
    }

    for (let i = 0; i < 76; i++) {
        createRock((Math.random() - 0.5) * 300, (Math.random() - 0.5) * 300, 0.5 + Math.random() * 0.8);
    }

    for (let i = 0; i < 8; i++) {
        const point = randomForestPosition();
        createMineableRock(point.x, point.z, 'medium');
    }
    for (let i = 0; i < 5; i++) {
        const point = randomForestPosition();
        createMineableRock(point.x, point.z, 'large');
    }
}

function generateWorld(seed) {
    const originalRandom = Math.random;
    let state = seed >>> 0 || 1;
    Math.random = () => {
        state ^= state << 13;
        state ^= state >>> 17;
        state ^= state << 5;
        return (state >>> 0) / 4294967296;
    };
    try {
        createWorld();
        createPickups();
        basePickupCount = pickups.length;
        populateWildlife();
    } finally {
        Math.random = originalRandom;
    }
}

function randomForestPosition(minimumRadius = 12) {
    for (let attempt = 0; attempt < 120; attempt++) {
        const angle = Math.random() * Math.PI * 2;
        const radius = minimumRadius + Math.random() * (150 - minimumRadius);
        const x = Math.cos(angle) * radius;
        const z = Math.sin(angle) * radius;
        const nearPond = Math.hypot(x - 25, z - 8) < 10;
        const nearSpawn = Math.hypot(x, z - 9) < 8;
        if (!nearPond && !nearSpawn) return { x, z };
    }
    return { x: (Math.random() - 0.5) * 100, z: (Math.random() - 0.5) * 100 };
}

function formatBuildingCost(piece) {
    return [
        piece.wood ? `${piece.wood} wood` : '',
        piece.stone ? `${piece.stone} stone` : '',
        piece.flint ? `${piece.flint} flint` : ''
    ].filter(Boolean).join(' · ');
}

function renderBuildingOptions() {
    const recipes = document.querySelector('#building-recipes');
    const options = document.querySelector('#build-piece-options');
    recipes.replaceChildren();
    options.replaceChildren();

    for (const piece of buildingPieces) {
        const recipe = document.createElement('div');
        recipe.className = 'crafting-row building-recipe-row';
        const detail = document.createElement('div');
        const name = document.createElement('strong');
        name.textContent = piece.name;
        const cost = document.createElement('small');
        cost.textContent = formatBuildingCost(piece);
        detail.append(name, cost);
        const craftButton = document.createElement('button');
        craftButton.className = 'action-button';
        craftButton.type = 'button';
        craftButton.dataset.craftPiece = piece.type;
        craftButton.innerHTML = `CRAFT <span>Owned: <b data-piece-count="${piece.type}">0</b></span>`;
        craftButton.addEventListener('click', () => craftBuildingPiece(piece));
        recipe.append(detail, craftButton);
        recipes.append(recipe);

        const option = document.createElement('div');
        option.className = 'build-piece-option';
        option.dataset.buildPieceOption = piece.type;
        option.textContent = `${piece.hotkey} · ${piece.name} (0)`;
        options.append(option);
    }
}

function updateBuildingCounts() {
    for (const piece of buildingPieces) {
        const count = buildingInventory[piece.type];
        const recipeButton = document.querySelector(`[data-craft-piece="${piece.type}"]`);
        recipeButton.disabled = inventory.wood < piece.wood ||
            inventory.stone < piece.stone ||
            inventory.flint < (piece.flint ?? 0);
        document.querySelector(`[data-piece-count="${piece.type}"]`).textContent = String(count);
        const option = document.querySelector(`[data-build-piece-option="${piece.type}"]`);
        option.textContent = `${piece.hotkey} · ${piece.name} (${count})`;
        option.classList.toggle('selected', buildMode && selectedBuildType === piece.type);
        option.classList.toggle('unavailable', count === 0);
    }
}

function craftBuildingPiece(piece) {
    if (inventory.wood < piece.wood || inventory.stone < piece.stone || inventory.flint < (piece.flint ?? 0)) {
        showToast(`Requires ${formatBuildingCost(piece)}`);
        return;
    }
    inventory.wood -= piece.wood;
    inventory.stone -= piece.stone;
    inventory.flint -= piece.flint ?? 0;
    buildingInventory[piece.type]++;
    showToast(`${piece.name} crafted`);
    playTone(440);
    updateHud();
}

function addBuildingBox(group, geometry, material, x, y, z) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...geometry), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
}

function createBuildingPiece(type, preview = false) {
    const node = new THREE.Group();
    const materials = preview
        ? [new THREE.MeshBasicMaterial({ color: 0x55d878, transparent: true, opacity: 0.38, depthWrite: false })]
        : [
            new THREE.MeshStandardMaterial({ color: 0x795b39, roughness: 0.94 }),
            new THREE.MeshStandardMaterial({ color: 0x66685f, roughness: 0.98 }),
            new THREE.MeshStandardMaterial({ color: 0xb8c9ca, roughness: 0.3, metalness: 0.1, transparent: true, opacity: 0.36 })
        ];
    const wood = materials[0];
    const stone = preview ? wood : materials[1];
    const glass = preview ? wood : materials[2];
    let pivot = null;
    let movingPanel = null;

    if (type === 'foundation') {
        addBuildingBox(node, [4, 0.24, 4], stone, 0, 0.12, 0);
    } else if (type === 'wall' || type === 'roof') {
        addBuildingBox(node, type === 'wall' ? [4, 2.5, 0.18] : [4, 0.18, 4], wood,
            0, type === 'wall' ? 1.25 : 2.72, 0);
    } else if (type === 'doorframe') {
        addBuildingBox(node, [1.2, 2.5, 0.18], wood, -1.4, 1.25, 0);
        addBuildingBox(node, [1.2, 2.5, 0.18], wood, 1.4, 1.25, 0);
        addBuildingBox(node, [0.18, 2.4, 0.18], wood, -0.72, 1.2, 0);
        addBuildingBox(node, [0.18, 2.4, 0.18], wood, 0.72, 1.2, 0);
        addBuildingBox(node, [1.62, 0.2, 0.18], wood, 0, 2.3, 0);
    } else if (type === 'window') {
        addBuildingBox(node, [0.18, 2.5, 0.18], wood, -1.72, 1.25, 0);
        addBuildingBox(node, [0.18, 2.5, 0.18], wood, 1.72, 1.25, 0);
        addBuildingBox(node, [3.62, 0.18, 0.18], wood, 0, 2.4, 0);
        addBuildingBox(node, [3.62, 0.18, 0.18], wood, 0, 0.1, 0);
        addBuildingBox(node, [3.35, 1.9, 0.04], glass, 0, 1.25, 0);
    } else if (type === 'door' || type === 'gate') {
        const width = type === 'door' ? 1.3 : 1.8;
        const height = type === 'door' ? 2.2 : 1.25;
        pivot = new THREE.Group();
        pivot.position.x = -width / 2;
        movingPanel = addBuildingBox(pivot, [width, height, 0.12], wood, width / 2, height / 2, 0);
        if (type === 'gate') {
            addBuildingBox(pivot, [width, 0.1, 0.14], stone, width / 2, height * 0.72, 0);
            addBuildingBox(pivot, [width, 0.1, 0.14], stone, width / 2, height * 0.3, 0);
        }
        node.add(pivot);
    } else if (type === 'stairs') {
        for (let step = 0; step < 6; step++) {
            addBuildingBox(node, [1.5, 0.06, 0.42], wood, 0, 0.03 + step * 0.045, 1.05 - step * 0.38);
        }
    } else if (type === 'fencePost') {
        addBuildingBox(node, [0.2, 1.3, 0.2], wood, 0, 0.65, 0);
    } else if (type === 'fenceSection') {
        addBuildingBox(node, [2, 0.11, 0.12], wood, 0, 0.9, 0);
        addBuildingBox(node, [2, 0.11, 0.12], wood, 0, 0.35, 0);
    }
    return { node, pivot, movingPanel };
}

function nearStaticObstacle(x, z, halfX, halfZ, ignoreBuilding = false) {
    return colliders.some(collider => {
        if (collider.active === false || (ignoreBuilding && collider.building)) return false;
        const overlapX = halfX + (collider.halfX ?? collider.radius ?? 0);
        const overlapZ = halfZ + (collider.halfZ ?? collider.radius ?? 0);
        return Math.abs(x - collider.x) < overlapX && Math.abs(z - collider.z) < overlapZ;
    });
}

function buildingFootprintOverlaps(x, z, halfX, halfZ, excludedTypes = []) {
    return buildings.some(building => !excludedTypes.includes(building.type) &&
        (building.colliders ?? []).some(collider => collider.active !== false &&
            Math.abs(x - collider.x) < halfX + collider.halfX &&
            Math.abs(z - collider.z) < halfZ + collider.halfZ));
}

function animalsInsideFoundation(foundation) {
    return [...deer, ...wolves, ...foxes, ...rabbits].some(animal =>
        animalIsAlive(animal) &&
        Math.abs(animal.x - foundation.x) < 1.8 &&
        Math.abs(animal.z - foundation.z) < 1.8);
}

function animalIsAlive(animal) {
    return !animal.defeated &&
        animal.active !== false &&
        !animal.node?.userData.resourceTarget?.defeated &&
        !animal.animal?.userData.resourceTarget?.defeated;
}

function getFoundationEdge(point, preferredYaw = null) {
    let best = null;
    for (const foundation of buildings.filter(building => building.type === 'foundation')) {
        const edges = [
            { side: 'north', x: foundation.x, z: foundation.z - 2, yaw: 0 },
            { side: 'south', x: foundation.x, z: foundation.z + 2, yaw: 0 },
            { side: 'west', x: foundation.x - 2, z: foundation.z, yaw: Math.PI / 2 },
            { side: 'east', x: foundation.x + 2, z: foundation.z, yaw: Math.PI / 2 }
        ];
        for (const edge of edges) {
            if (preferredYaw !== null && Math.abs(Math.sin(edge.yaw - preferredYaw)) > 0.1) continue;
            const distance = Math.hypot(point.x - edge.x, point.z - edge.z);
            if (!best || distance < best.distance) best = { ...edge, foundation, distance };
        }
    }
    return best;
}

function getFenceSpan(point, rotation) {
    let best = null;
    const seen = new Set();
    for (const post of buildings.filter(building => building.type === 'fencePost')) {
        const offsets = rotation % Math.PI === 0 ? [[2, 0], [-2, 0]] : [[0, 2], [0, -2]];
        for (const [dx, dz] of offsets) {
            const other = buildings.find(candidate => candidate.type === 'fencePost' &&
                Math.hypot(candidate.x - (post.x + dx), candidate.z - (post.z + dz)) < 0.1);
            if (!other) continue;
            const pairKey = [post.id, other.id].sort((a, b) => a - b).join(':');
            if (seen.has(pairKey)) continue;
            seen.add(pairKey);
            const midpoint = { x: (post.x + other.x) / 2, z: (post.z + other.z) / 2 };
            const distance = Math.hypot(point.x - midpoint.x, point.z - midpoint.z);
            if (!best || distance < best.distance) best = { x: midpoint.x, z: midpoint.z, yaw: rotation, post, other, distance };
        }
    }
    return best;
}

function getBuildingPlacement(type, point) {
    const placement = { x: point.x, y: 0, z: point.z, yaw: buildRotation, valid: false, foundation: null, slot: null };
    if (Math.hypot(point.x - player.x, point.z - player.z) > 10) return placement;
    if (Math.hypot(point.x - 25, point.z - 8) < 9) return placement;

    if (type === 'foundation') {
        placement.x = Math.round(point.x / 4) * 4;
        placement.z = Math.round(point.z / 4) * 4;
        placement.valid = !nearStaticObstacle(placement.x, placement.z, 1.8, 1.8) &&
            Math.hypot(placement.x - player.x, placement.z - player.z) > 2.4 &&
            !animalsInsideFoundation(placement) &&
            !buildings.some(building => building.type === 'foundation' &&
                Math.hypot(placement.x - building.x, placement.z - building.z) < 3.9);
    } else if (['wall', 'doorframe', 'window', 'door', 'roof', 'stairs'].includes(type)) {
        const edge = getFoundationEdge(point, type === 'roof' ? null : buildRotation);
        if (!edge || edge.distance > 3.2) return placement;
        placement.foundation = edge.foundation;
        placement.x = edge.x;
        placement.z = edge.z;
        placement.yaw = edge.yaw;
        placement.slot = edge.side;
        const content = edge.foundation.slots[edge.side];
        if (type === 'roof') {
            placement.y = 2.6;
            placement.x = edge.foundation.x;
            placement.z = edge.foundation.z;
            placement.yaw = edge.foundation.yaw;
            placement.valid = !edge.foundation.roof;
        } else if (type === 'stairs') {
            const outward = {
                north: [0, -1], south: [0, 1], west: [-1, 0], east: [1, 0]
            }[edge.side];
            placement.x += outward[0] * 1.45;
            placement.z += outward[1] * 1.45;
            placement.yaw = Math.atan2(outward[0], outward[1]);
            placement.valid = !edge.foundation.stairs?.includes(edge.side) &&
                !buildings.some(building => building.type === 'stairs' &&
                    Math.hypot(building.x - placement.x, building.z - placement.z) < 1) &&
                !nearStaticObstacle(placement.x, placement.z, 0.7, 0.8);
        } else if (type === 'door') {
            placement.valid = content?.type === 'doorframe' && !content.door;
        } else {
            const completesEnclosure = ['north', 'south', 'east', 'west']
                .every(side => side === edge.side || Boolean(edge.foundation.slots[side]));
            const wallAnchorOccupied = buildings.some(building =>
                ['wall', 'doorframe', 'window'].includes(building.type) &&
                Math.hypot(building.x - edge.x, building.z - edge.z) < 0.2);
            const vertical = Math.abs(Math.sin(edge.yaw)) > 0.5;
            const fenceOverlap = buildings.some(building =>
                ['fenceSection', 'gate'].includes(building.type) &&
                (building.colliders ?? []).some(collider =>
                    Math.abs(edge.x - collider.x) < (vertical ? 0.18 : 2) + collider.halfX &&
                    Math.abs(edge.z - collider.z) < (vertical ? 2 : 0.18) + collider.halfZ));
            placement.valid = !content &&
                !wallAnchorOccupied &&
                !fenceOverlap &&
                !(completesEnclosure && animalsInsideFoundation(edge.foundation));
        }
    } else if (type === 'fencePost') {
        placement.x = Math.round(point.x);
        placement.z = Math.round(point.z);
        placement.valid = !buildings.some(building => building.type === 'fencePost' &&
            Math.hypot(placement.x - building.x, placement.z - building.z) < 0.8) &&
            !nearStaticObstacle(placement.x, placement.z, 0.25, 0.25);
    } else if (type === 'fenceSection' || type === 'gate') {
        const span = getFenceSpan(point, buildRotation);
        if (!span || span.distance > 2) return placement;
        placement.x = span.x;
        placement.z = span.z;
        placement.yaw = span.yaw;
        placement.posts = [span.post, span.other];
        const blocked = buildings.some(building =>
            (building.type === 'fenceSection' || building.type === 'gate') &&
            Math.hypot(building.x - span.x, building.z - span.z) < 0.2);
        const vertical = Math.abs(Math.sin(placement.yaw)) > 0.5;
        const halfX = vertical ? 0.16 : 1;
        const halfZ = vertical ? 1 : 0.16;
        placement.valid = !blocked &&
            !nearStaticObstacle(placement.x, placement.z, halfX, halfZ, true) &&
            !buildingFootprintOverlaps(placement.x, placement.z, halfX, halfZ, ['fencePost']);
    }
    if (placement.valid &&
        (Math.hypot(placement.x - player.x, placement.z - player.z) > 10 ||
            Math.hypot(placement.x - 25, placement.z - 8) < 9)) {
        placement.valid = false;
    }
    return placement;
}

function updateBuildPreview() {
    if (!buildMode || !selectedBuildType || !buildPreview) return;
    camera.updateMatrixWorld(true);
    interactionRaycaster.setFromCamera(screenCenter, camera);
    const point = new THREE.Vector3();
    const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const hit = interactionRaycaster.ray.intersectPlane(groundPlane, point);
    if (!hit || point.distanceTo(camera.position) > 14) {
        point.set(player.x - Math.sin(yaw) * 5, 0, player.z - Math.cos(yaw) * 5);
    }
    buildPreviewPlacement = getBuildingPlacement(selectedBuildType, point);
    buildPreview.node.position.set(
        buildPreviewPlacement.x,
        buildPreviewPlacement.y,
        buildPreviewPlacement.z
    );
    buildPreview.node.rotation.y = buildPreviewPlacement.yaw;
    for (const mesh of buildPreview.node.children.flatMap(child => child.isMesh ? [child] : child.children.filter(item => item.isMesh))) {
        mesh.material.color.set(buildPreviewPlacement.valid ? 0x55d878 : 0xf05a54);
    }
}

function selectBuildPiece(type) {
    if (buildingInventory[type] < 1) {
        showToast(`Craft a ${buildingPieces.find(piece => piece.type === type).name} first`);
        return;
    }
    selectedBuildType = type;
    if (buildPreview) {
        scene.remove(buildPreview.node);
        disposeBuildingNode(buildPreview.node);
        buildPreview = null;
    }
    buildPreview = createBuildingPiece(type, true);
    scene.add(buildPreview.node);
    updateBuildPreview();
    updateBuildingCounts();
}

function beginBuildingMode() {
    if (buildMode) {
        cancelBuildingMode();
        return;
    }
    if (!buildingPieces.some(piece => buildingInventory[piece.type] > 0)) {
        showToast('Craft a building piece in the backpack first');
        return;
    }
    keys.clear();
    buildMode = true;
    selectedBuildType = buildingPieces.find(piece => buildingInventory[piece.type] > 0).type;
    document.querySelector('#build-mode-panel').hidden = false;
    selectBuildPiece(selectedBuildType);
    updateBuildingCounts();
}

function cancelBuildingMode() {
    if (!buildMode) return;
    buildMode = false;
    keys.clear();
    if (buildPreview) {
        scene.remove(buildPreview.node);
        disposeBuildingNode(buildPreview.node);
    }
    buildPreview = null;
    buildPreviewPlacement = null;
    document.querySelector('#build-mode-panel').hidden = true;
    updateBuildingCounts();
}

function disposeBuildingNode(node) {
    const geometries = new Set();
    const materials = new Set();
    node.traverse(object => {
        if (!object.isMesh) return;
        geometries.add(object.geometry);
        for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
            materials.add(material);
        }
    });
    geometries.forEach(geometry => geometry.dispose());
    materials.forEach(material => material.dispose());
}

function createPlacedBuilding(type, placement) {
    const piece = createBuildingPiece(type);
    const building = {
        id: nextBuildingId++,
        type,
        x: placement.x,
        y: placement.y,
        z: placement.z,
        yaw: placement.yaw,
        foundationIndex: placement.foundation ? buildings.indexOf(placement.foundation) : null,
        slot: placement.slot ?? null,
        node: piece.node,
        pivot: piece.pivot,
        targetOpen: false,
        slots: {},
        stairs: []
    };
    piece.node.position.set(building.x, building.y, building.z);
    piece.node.rotation.y = building.yaw;
    scene.add(piece.node);
    buildings.push(building);

    if (type === 'foundation') return building;
    if (type === 'wall' || type === 'doorframe' || type === 'window') {
        placement.foundation.slots[placement.slot] = building;
        if (type === 'wall' || type === 'window') {
            addBuildingCollider(building, type === 'wall' ? 2 : 1.85, 0.18);
        } else {
            addBuildingCollider(building, 0.6, 0.18, -1.4);
            addBuildingCollider(building, 0.6, 0.18, 1.4);
        }
    } else if (type === 'door') {
        placement.foundation.slots[placement.slot].door = building;
        addBuildingCollider(building, 0.65, 0.16);
        attachDoorInteraction(building, piece.movingPanel);
    } else if (type === 'roof') {
        placement.foundation.roof = building;
    } else if (type === 'stairs') {
        placement.foundation.stairs ??= [];
        placement.foundation.stairs.push(placement.slot);
    } else if (type === 'fencePost') {
        addBuildingCollider(building, 0.2, 0.2);
    } else {
        addBuildingCollider(building, 1, 0.16);
        if (type === 'gate') attachDoorInteraction(building, piece.movingPanel);
    }
    return building;
}

function addBuildingCollider(building, halfWidth, thickness, offsetX = 0) {
    const rotated = Math.abs(Math.sin(building.yaw)) > 0.5;
    const collider = {
        x: building.x + Math.cos(building.yaw) * offsetX,
        z: building.z - Math.sin(building.yaw) * offsetX,
        halfX: rotated ? thickness : halfWidth,
        halfZ: rotated ? halfWidth : thickness,
        active: true,
        building: true,
        blocksAnimals: true
    };
    building.colliders ??= [];
    building.colliders.push(collider);
    building.collider ??= collider;
    colliders.push(collider);
}

function attachDoorInteraction(building, panel) {
    const target = { kind: 'buildingDoor', active: true, building };
    panel.userData.resourceTarget = target;
    interactiveMeshes.push(panel);
    building.interactionTarget = target;
}

function placeBuildingPiece() {
    if (!buildMode || !selectedBuildType || buildingInventory[selectedBuildType] < 1) return;
    updateBuildPreview();
    if (!buildPreviewPlacement?.valid) {
        showToast('This piece cannot be placed here');
        return;
    }
    const placement = { ...buildPreviewPlacement };
    createPlacedBuilding(selectedBuildType, placement);
    buildingInventory[selectedBuildType]--;
    showToast(`${buildingPieces.find(piece => piece.type === selectedBuildType).name} placed`);
    playTone(520);
    updateHud();
    if (buildingInventory[selectedBuildType] === 0) {
        selectedBuildType = null;
        scene.remove(buildPreview.node);
        disposeBuildingNode(buildPreview.node);
        buildPreview = null;
        if (!buildingPieces.some(piece => buildingInventory[piece.type] > 0)) cancelBuildingMode();
    }
}

function toggleBuildingDoor(target) {
    const building = target.building;
    if (!building?.collider) return;
    const closing = building.targetOpen;
    if (closing && doorOccupied(building)) {
        showToast('Move clear of the doorway first');
        return;
    }
    building.targetOpen = !building.targetOpen;
    building.collider.active = !building.targetOpen;
    showToast(`${building.type === 'gate' ? 'Gate' : 'Door'} ${building.targetOpen ? 'opening' : 'closing'}`);
}

function doorOccupied(building) {
    const inBounds = (x, z, radius) => Math.abs(x - building.x) < (building.collider.halfX + radius) &&
        Math.abs(z - building.z) < (building.collider.halfZ + radius);
    if (inBounds(player.x, player.z, 0.3)) return true;
    return [...deer, ...wolves, ...foxes, ...rabbits].some(animal =>
        animalIsAlive(animal) && inBounds(animal.x, animal.z, 0.35));
}

function createPickup(type, x, z, subtype = 'log', pickupAmount = 1) {
    const group = new THREE.Group();
    let amount = 1;
    const meshes = [];

    if (type === 'wood') {
        const addLog = (length, radius, px, py, pz, yaw = 0) => {
            const log = new THREE.Mesh(
                new THREE.CylinderGeometry(radius * 0.88, radius, length, 7),
                materials.woodPickup
            );
            log.rotation.set(0, yaw, Math.PI / 2);
            log.position.set(px, py, pz);
            log.castShadow = true;
            group.add(log);
            meshes.push(log);
        };

        if (subtype === 'branch') {
            addLog(0.9, 0.075, 0, 0.075, 0);
            addLog(0.32, 0.045, 0.1, 0.13, 0.06, 0.45);
            amount = 1;
        } else if (subtype === 'pile') {
            addLog(1.05, 0.12, -0.12, 0.12, -0.18, 0);
            addLog(1.05, 0.12, 0.12, 0.12, 0.18, 0);
            addLog(0.9, 0.12, 0, 0.34, 0, Math.PI / 2);
            amount = 5;
        } else {
            addLog(1.65, 0.19, 0, 0.19, 0, Math.random() * Math.PI);
            amount = 3;
        }
    } else if (type === 'stone') {
        const mesh = new THREE.Mesh(new THREE.DodecahedronGeometry(0.17, 0), materials.rock);
        mesh.position.y = 0.15;
        mesh.scale.set(1.2, 0.72, 0.9);
        mesh.rotation.set(Math.random() * 0.3, Math.random() * Math.PI, Math.random() * 0.2);
        mesh.castShadow = true;
        group.add(mesh);
        meshes.push(mesh);
        amount = 1;
    } else if (type === 'flint') {
        const mesh = new THREE.Mesh(
            new THREE.DodecahedronGeometry(0.16, 1),
            new THREE.MeshStandardMaterial({ color: 0x3f4640, roughness: 0.72, metalness: 0.12 })
        );
        mesh.position.y = 0.14;
        mesh.scale.set(1.25, 0.58, 0.85);
        mesh.rotation.set(Math.random() * 0.3, Math.random() * Math.PI, Math.random() * 0.2);
        mesh.castShadow = true;
        group.add(mesh);
        meshes.push(mesh);
        amount = 1;
    } else if (type === 'meat') {
        const mesh = new THREE.Mesh(
            new THREE.BoxGeometry(0.5, 0.12, 0.28),
            new THREE.MeshStandardMaterial({ color: 0x963f32, roughness: 0.82 })
        );
        mesh.position.y = 0.12;
        mesh.castShadow = true;
        group.add(mesh);
        meshes.push(mesh);
        amount = pickupAmount;
    } else {
        const stem = new THREE.Mesh(
            new THREE.ConeGeometry(0.24, 0.55, 5),
            new THREE.MeshStandardMaterial({ color: 0x557043, roughness: 1 })
        );
        stem.position.y = 0.28;
        group.add(stem);
        meshes.push(stem);
        for (let i = 0; i < 3; i++) {
            const berry = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), materials.berry);
            berry.position.set((Math.random() - 0.5) * 0.36, 0.39 + Math.random() * 0.2, (Math.random() - 0.5) * 0.36);
            group.add(berry);
            meshes.push(berry);
        }
        amount = 2;
    }

    group.position.set(x, 0, z);
    scene.add(group);
    const pickup = {
        kind: 'pickup',
        type,
        subtype,
        amount,
        x,
        z,
        node: group,
        group,
        meshes,
        collected: false,
        active: true
    };
    meshes.forEach(mesh => {
        mesh.userData.resourceTarget = pickup;
        interactiveMeshes.push(mesh);
    });
    pickups.push(pickup);
    resourceTargets.push(pickup);
}

function createBerryBush(x, z) {
    const bush = new THREE.Group();
    const foliage = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.58, 1),
        materials.leaves[Math.floor(Math.random() * materials.leaves.length)]
    );
    foliage.position.y = 0.48;
    foliage.scale.set(1.2, 0.8, 1);
    foliage.castShadow = true;
    bush.add(foliage);
    const berries = [];
    for (let i = 0; i < 5; i++) {
        const berry = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), materials.berry);
        const angle = i * Math.PI * 0.4;
        berry.position.set(Math.cos(angle) * 0.42, 0.48 + (i % 2) * 0.2, Math.sin(angle) * 0.42);
        bush.add(berry);
        berries.push(berry);
    }

    bush.position.set(x, 0, z);
    scene.add(bush);
    const pickup = {
        kind: 'pickup',
        type: 'berries',
        amount: 3,
        x,
        z,
        node: bush,
        group: bush,
        meshes: [foliage, ...berries],
        collected: false,
        active: true
    };
    pickup.meshes.forEach(mesh => {
        mesh.userData.resourceTarget = pickup;
        interactiveMeshes.push(mesh);
    });
    pickups.push(pickup);
    resourceTargets.push(pickup);
}

function registerAnimalTarget(animal, kind, meatAmount, health = 20) {
    const target = {
        kind,
        animal,
        health,
        maxHealth: health,
        meatAmount,
        active: true,
        defeated: false,
        meatDropped: false
    };
    animal.userData.resourceTarget = target;
    animal.traverse(mesh => {
        if (mesh.isMesh) {
            mesh.userData.resourceTarget = target;
        }
    });
    interactiveMeshes.push(...animal.children.filter(child => child.isMesh));
    return target;
}

function createPickups() {
    const woodObjects = [
        ...Array.from({ length: 8 }, () => 'log'),
        ...Array.from({ length: 16 }, () => 'branch'),
        ...Array.from({ length: 4 }, () => 'pile')
    ];

    for (const subtype of woodObjects) {
        const point = randomForestPosition();
        createPickup('wood', point.x, point.z, subtype);
    }
    for (let i = 0; i < 24; i++) {
        const point = randomForestPosition();
        createPickup('stone', point.x, point.z);
    }
    for (let i = 0; i < 24; i++) {
        const point = randomForestPosition();
        createBerryBush(point.x, point.z);
    }
    for (let i = 0; i < 18; i++) {
        const point = randomForestPosition();
        createPickup('flint', point.x, point.z);
    }
}

function addAntlerBranch(parent, start, end, radius, material) {
    const direction = new THREE.Vector3().subVectors(end, start);
    const branch = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.45, radius, direction.length(), 6), material);
    branch.position.copy(start).add(end).multiplyScalar(0.5);
    branch.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
    parent.add(branch);
}

let deerFurTexture;

function getDeerFurTexture() {
    if (deerFurTexture) return deerFurTexture;

    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const context = canvas.getContext('2d');
    context.fillStyle = '#eee8dc';
    context.fillRect(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < 1500; i++) {
        const x = Math.random() * canvas.width;
        const y = Math.random() * canvas.height;
        context.strokeStyle = Math.random() < 0.82
            ? 'rgba(77, 58, 42, 0.14)'
            : 'rgba(255, 250, 235, 0.32)';
        context.lineWidth = 0.35 + Math.random() * 0.55;
        context.beginPath();
        context.moveTo(x, y);
        context.lineTo(x + (Math.random() - 0.5) * 2, y + 1 + Math.random() * 5);
        context.stroke();
    }

    deerFurTexture = new THREE.CanvasTexture(canvas);
    deerFurTexture.wrapS = THREE.RepeatWrapping;
    deerFurTexture.wrapT = THREE.RepeatWrapping;
    deerFurTexture.repeat.set(2, 1);
    deerFurTexture.colorSpace = THREE.SRGBColorSpace;
    deerFurTexture.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return deerFurTexture;
}

function createDeer(x, z, hasAntlers = false) {
    const animal = new THREE.Group();
    const coat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(0x76513a).offsetHSL((Math.random() - 0.5) * 0.025, 0, (Math.random() - 0.5) * 0.07),
        map: getDeerFurTexture(),
        roughness: 0.96
    });
    const darkCoat = new THREE.MeshStandardMaterial({ color: 0x46382d, roughness: 1 });
    const cream = new THREE.MeshStandardMaterial({ color: 0xd7c4a4, roughness: 0.98 });
    const hoofMaterial = new THREE.MeshStandardMaterial({ color: 0x302a25, roughness: 1 });
    const eyeMaterial = new THREE.MeshStandardMaterial({ color: 0x17130f, roughness: 0.42 });

    const body = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), coat);
    body.position.set(0, 1.14, 0);
    body.scale.set(0.55, 0.45, 1.04);
    body.castShadow = true;
    body.receiveShadow = true;
    animal.add(body);

    const chest = new THREE.Mesh(new THREE.SphereGeometry(0.45, 12, 10), coat);
    chest.position.set(0, 1.17, 0.66);
    chest.scale.set(0.77, 1, 0.83);
    chest.castShadow = true;
    animal.add(chest);

    const rump = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), cream);
    rump.position.set(0, 1.23, -0.83);
    rump.scale.set(0.9, 0.87, 0.3);
    animal.add(rump);

    const neck = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.58, 5, 10), coat);
    neck.position.set(0, 1.57, 0.82);
    neck.rotation.x = 0.42;
    neck.castShadow = true;
    animal.add(neck);

    const headPivot = new THREE.Group();
    headPivot.position.set(0, 1.84, 1.12);
    animal.add(headPivot);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.27, 14, 10), coat);
    head.position.set(0, 0.02, 0.12);
    head.scale.set(0.76, 0.83, 1.2);
    head.castShadow = true;
    headPivot.add(head);

    const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), cream);
    muzzle.position.set(0, -0.08, 0.39);
    muzzle.scale.set(0.82, 0.72, 1.05);
    headPivot.add(muzzle);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), hoofMaterial);
    nose.position.set(0, -0.12, 0.51);
    headPivot.add(nose);

    for (const side of [-1, 1]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), eyeMaterial);
        eye.position.set(side * 0.19, 0.1, 0.23);
        headPivot.add(eye);
        const ear = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 6), darkCoat);
        ear.position.set(side * 0.3, 0.2, -0.03);
        ear.scale.set(0.46, 0.55, 1.65);
        ear.rotation.y = side * 0.38;
        headPivot.add(ear);
    }

    if (hasAntlers) {
        const antlerMaterial = new THREE.MeshStandardMaterial({ color: 0x9a8061, roughness: 0.96 });
        for (const side of [-1, 1]) {
            const base = new THREE.Vector3(side * 0.13, 0.22, 0.02);
            const crown = new THREE.Vector3(side * 0.24, 0.62, 0);
            const outer = new THREE.Vector3(side * 0.43, 0.77, 0);
            addAntlerBranch(headPivot, base, crown, 0.055, antlerMaterial);
            addAntlerBranch(headPivot, crown, outer, 0.048, antlerMaterial);
            addAntlerBranch(
                headPivot,
                new THREE.Vector3(side * 0.23, 0.43, 0),
                new THREE.Vector3(side * 0.42, 0.52, 0),
                0.035,
                antlerMaterial
            );
            addAntlerBranch(
                headPivot,
                new THREE.Vector3(side * 0.34, 0.67, 0),
                new THREE.Vector3(side * 0.36, 0.9, 0),
                0.03,
                antlerMaterial
            );
        }
    }

    const legs = [];
    for (const side of [-1, 1]) {
        for (const fore of [true, false]) {
            const hip = new THREE.Group();
            hip.position.set(side * 0.31, fore ? 0.86 : 0.9, fore ? 0.59 : -0.66);
            animal.add(hip);

            const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.065, 0.43, 8), coat);
            upper.position.y = -0.2;
            upper.castShadow = true;
            hip.add(upper);

            const knee = new THREE.Group();
            knee.position.y = -0.4;
            hip.add(knee);
            const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.038, 0.42, 7), darkCoat);
            lower.position.y = -0.2;
            lower.castShadow = true;
            knee.add(lower);

            const hoof = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.09, 0.17), hoofMaterial);
            hoof.position.set(0, -0.405, 0.025);
            hoof.castShadow = true;
            knee.add(hoof);
            legs.push({ hip, knee, phase: (side === 1) !== fore ? Math.PI : 0 });
        }
    }

    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.36, 7), cream);
    tail.position.set(0, 1.25, -1.05);
    tail.rotation.x = Math.PI / 2;
    animal.add(tail);

    animal.position.set(x, 0, z);
    scene.add(animal);
    const target = {
        animal,
        x,
        z,
        anchorX: x,
        anchorZ: z,
        targetX: x,
        targetZ: z,
        kind: 'deer',
        health: 30,
        maxHealth: 30,
        meatAmount: 4,
        active: true,
        defeated: false,
        meatDropped: false,
        speed: 0,
        heading: Math.PI,
        nextDecision: elapsed + 1 + Math.random() * 3,
        phase: Math.random() * Math.PI * 2,
        legs,
        headPivot
    };
    animal.traverse(mesh => {
        if (mesh.isMesh) {
            mesh.userData.resourceTarget = target;
        }
    });
    interactiveMeshes.push(...animal.children.filter(child => child.isMesh));
    deer.push(target);
    return target;
}

function addAnimalLegs(node, furMaterial, pawMaterial, options) {
    const legs = [];
    for (const side of [-1, 1]) {
        for (const fore of [true, false]) {
            const upperLength = fore ? options.frontUpper : options.backUpper;
            const lowerLength = fore ? options.frontLower : options.backLower;
            const hip = new THREE.Group();
            hip.position.set(
                side * options.sideOffset,
                upperLength + lowerLength + options.pawRadius * 0.3,
                fore ? options.frontZ : options.backZ
            );
            node.add(hip);

            const upper = new THREE.Mesh(
                new THREE.CylinderGeometry(options.upperRadius * 0.78, options.upperRadius, upperLength, 7),
                furMaterial
            );
            upper.position.y = -upperLength / 2;
            upper.castShadow = true;
            hip.add(upper);

            const knee = new THREE.Group();
            knee.position.y = -upperLength;
            hip.add(knee);
            const lower = new THREE.Mesh(
                new THREE.CylinderGeometry(options.lowerRadius * 0.72, options.lowerRadius, lowerLength, 7),
                furMaterial
            );
            lower.position.y = -lowerLength / 2;
            lower.castShadow = true;
            knee.add(lower);

            const paw = new THREE.Mesh(
                new THREE.SphereGeometry(options.pawRadius, 8, 6),
                pawMaterial
            );
            paw.position.set(0, -lowerLength + options.pawRadius * 0.25, 0.045);
            paw.scale.set(1, 0.58, 1.4);
            paw.castShadow = true;
            knee.add(paw);
            legs.push({ hip, knee, phase: (side === 1) !== fore ? Math.PI : 0 });
        }
    }
    return legs;
}

function createWolf(x, z) {
    const wolf = new THREE.Group();
    const fur = new THREE.MeshStandardMaterial({ color: 0x555a59, roughness: 0.96 });
    const paleFur = new THREE.MeshStandardMaterial({ color: 0xaaa99e, roughness: 0.98 });
    const darkFur = new THREE.MeshStandardMaterial({ color: 0x373a38, roughness: 1 });
    const eyeMaterial = new THREE.MeshStandardMaterial({ color: 0xe0bd63, roughness: 0.4 });
    const noseMaterial = new THREE.MeshStandardMaterial({ color: 0x211d1a, roughness: 0.7 });

    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.36, 0.88, 6, 10), fur);
    body.rotation.x = Math.PI / 2;
    body.position.set(0, 0.88, -0.08);
    body.scale.set(1, 0.9, 1.08);
    body.castShadow = true;
    wolf.add(body);

    const chest = new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 10), paleFur);
    chest.position.set(0, 0.76, 0.42);
    chest.scale.set(0.85, 1.1, 0.75);
    chest.castShadow = true;
    wolf.add(chest);

    const headPivot = new THREE.Group();
    headPivot.position.set(0, 1.02, 0.72);
    wolf.add(headPivot);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.29, 12, 10), fur);
    head.position.set(0, 0.03, 0.08);
    head.scale.set(0.88, 0.92, 1.05);
    head.castShadow = true;
    headPivot.add(head);

    const muzzle = new THREE.Mesh(new THREE.CapsuleGeometry(0.105, 0.22, 4, 8), paleFur);
    muzzle.rotation.x = Math.PI / 2;
    muzzle.position.set(0, -0.08, 0.34);
    muzzle.scale.set(0.82, 0.78, 1);
    headPivot.add(muzzle);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 6), noseMaterial);
    nose.position.set(0, -0.045, 0.51);
    headPivot.add(nose);

    const ears = [];
    for (const side of [-1, 1]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), eyeMaterial);
        eye.position.set(side * 0.21, 0.11, 0.19);
        headPivot.add(eye);
        const ear = new THREE.Mesh(new THREE.ConeGeometry(0.105, 0.3, 5), darkFur);
        ear.position.set(side * 0.19, 0.34, -0.015);
        ear.rotation.z = side * -0.14;
        ear.castShadow = true;
        headPivot.add(ear);
        ears.push(ear);
    }

    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.88, -0.78);
    wolf.add(tailPivot);
    const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.42, 4, 7), fur);
    tail.rotation.x = -Math.PI / 2;
    tail.position.z = -0.24;
    tail.castShadow = true;
    tailPivot.add(tail);

    const legs = addAnimalLegs(wolf, darkFur, darkFur, {
        sideOffset: 0.25, frontZ: 0.46, backZ: -0.5,
        frontUpper: 0.34, frontLower: 0.3, backUpper: 0.35, backLower: 0.3,
        upperRadius: 0.085, lowerRadius: 0.065, pawRadius: 0.09
    });

    wolf.position.set(x, 0, z);
    scene.add(wolf);
    const wolfState = {
        node: wolf, x, z, targetX: x, targetZ: z, heading: Math.PI,
        nextDecision: elapsed + Math.random() * 4, phase: Math.random() * 6,
        kind: 'wolf', legs, body, headPivot, tailPivot, ears,
        lastGrowl: elapsed + Math.random() * 4
    };
    wolves.push(wolfState);
    registerAnimalTarget(wolf, 'wolf', 3).simulation = wolfState;
}

function createFox(x, z) {
    const fox = new THREE.Group();
    const fur = new THREE.MeshStandardMaterial({ color: 0xb95f32, roughness: 0.94 });
    const cream = new THREE.MeshStandardMaterial({ color: 0xe0c69f, roughness: 0.96 });
    const darkFur = new THREE.MeshStandardMaterial({ color: 0x43342b, roughness: 1 });
    const eyeMaterial = new THREE.MeshStandardMaterial({ color: 0x30251e, roughness: 0.42 });
    const noseMaterial = new THREE.MeshStandardMaterial({ color: 0x211b18, roughness: 0.7 });

    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.27, 0.72, 5, 9), fur);
    body.rotation.x = Math.PI / 2;
    body.position.set(0, 0.56, -0.08);
    body.castShadow = true;
    fox.add(body);
    const chest = new THREE.Mesh(new THREE.SphereGeometry(0.25, 10, 8), cream);
    chest.position.set(0, 0.51, 0.3);
    chest.scale.set(0.76, 0.95, 0.82);
    fox.add(chest);

    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.88, 0.55);
    fox.add(headPivot);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), fur);
    head.position.set(0, 0.03, 0.08);
    head.castShadow = true;
    headPivot.add(head);
    const muzzle = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.38, 7), cream);
    muzzle.rotation.x = Math.PI / 2;
    muzzle.position.set(0, -0.08, 0.32);
    headPivot.add(muzzle);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), noseMaterial);
    nose.position.set(0, -0.04, 0.51);
    headPivot.add(nose);

    const ears = [];
    for (const side of [-1, 1]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), eyeMaterial);
        eye.position.set(side * 0.15, 0.1, 0.17);
        headPivot.add(eye);
        const ear = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.28, 5), darkFur);
        ear.position.set(side * 0.14, 0.28, -0.035);
        ear.rotation.z = side * -0.1;
        ear.castShadow = true;
        headPivot.add(ear);
        ears.push(ear);
    }

    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.53, -0.58);
    fox.add(tailPivot);
    const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.55, 5, 8), fur);
    tail.rotation.x = -Math.PI / 2;
    tail.position.z = -0.3;
    tail.scale.set(1, 1, 1.25);
    tail.castShadow = true;
    tailPivot.add(tail);
    const tailTip = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), cream);
    tailTip.position.set(0, 0, -0.68);
    tailTip.scale.set(0.9, 0.9, 1.2);
    tailPivot.add(tailTip);

    const legs = addAnimalLegs(fox, fur, darkFur, {
        sideOffset: 0.18, frontZ: 0.34, backZ: -0.4,
        frontUpper: 0.23, frontLower: 0.2, backUpper: 0.24, backLower: 0.2,
        upperRadius: 0.055, lowerRadius: 0.042, pawRadius: 0.065
    });

    fox.position.set(x, 0, z);
    scene.add(fox);
    const foxState = {
        node: fox, x, z, targetX: x, targetZ: z, heading: Math.PI,
        nextDecision: elapsed + Math.random() * 5, phase: Math.random() * 6,
        kind: 'fox', legs, body, headPivot, tailPivot, ears
    };
    foxes.push(foxState);
    registerAnimalTarget(fox, 'fox', 2).simulation = foxState;
}

function createRabbit(x, z) {
    const rabbit = new THREE.Group();
    const fur = new THREE.MeshStandardMaterial({ color: 0x9b8669, roughness: 1 });
    const cream = new THREE.MeshStandardMaterial({ color: 0xe3d7c2, roughness: 0.98 });
    const noseMaterial = new THREE.MeshStandardMaterial({ color: 0xa97772, roughness: 0.68 });
    const eyeMaterial = new THREE.MeshStandardMaterial({ color: 0x211c18, roughness: 0.45 });

    const body = new THREE.Mesh(new THREE.SphereGeometry(0.25, 12, 10), fur);
    body.position.set(0, 0.27, -0.04);
    body.scale.set(0.82, 0.78, 1.25);
    body.castShadow = true;
    rabbit.add(body);
    for (const side of [-1, 1]) {
        const haunch = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), fur);
        haunch.position.set(side * 0.13, 0.2, -0.19);
        haunch.scale.set(0.85, 1, 1.1);
        rabbit.add(haunch);
    }

    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.39, 0.22);
    rabbit.add(headPivot);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), fur);
    head.position.set(0, 0.02, 0.07);
    head.castShadow = true;
    headPivot.add(head);
    const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), cream);
    muzzle.position.set(0, -0.045, 0.19);
    muzzle.scale.set(1, 0.72, 1.1);
    headPivot.add(muzzle);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), noseMaterial);
    nose.position.set(0, -0.025, 0.255);
    headPivot.add(nose);

    const earPivots = [];
    for (const side of [-1, 1]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 6), eyeMaterial);
        eye.position.set(side * 0.12, 0.06, 0.12);
        headPivot.add(eye);
        const earPivot = new THREE.Group();
        earPivot.position.set(side * 0.075, 0.13, -0.015);
        headPivot.add(earPivot);
        const ear = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.24, 4, 7), cream);
        ear.position.y = 0.17;
        ear.scale.set(0.82, 1, 0.72);
        ear.castShadow = true;
        earPivot.add(ear);
        earPivots.push(earPivot);
    }

    const tail = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), cream);
    tail.position.set(0, 0.29, -0.35);
    rabbit.add(tail);
    const legs = addAnimalLegs(rabbit, fur, fur, {
        sideOffset: 0.12, frontZ: 0.12, backZ: -0.2,
        frontUpper: 0.1, frontLower: 0.09, backUpper: 0.12, backLower: 0.1,
        upperRadius: 0.045, lowerRadius: 0.035, pawRadius: 0.055
    });

    rabbit.position.set(x, 0, z);
    scene.add(rabbit);
    const rabbitState = {
        node: rabbit, x, z, targetX: x, targetZ: z, heading: Math.PI,
        nextDecision: elapsed + Math.random() * 4, phase: Math.random() * 6,
        kind: 'rabbit', legs, body, headPivot, earPivots
    };
    rabbits.push(rabbitState);
    registerAnimalTarget(rabbit, 'rabbit', 1).simulation = rabbitState;
}

function createBird(x, z) {
    const bird = new THREE.Group();
    const feather = new THREE.MeshStandardMaterial({ color: 0x4e5f66, roughness: 0.9 });
    const breastMaterial = new THREE.MeshStandardMaterial({ color: 0xc3b89e, roughness: 0.96 });
    const beakMaterial = new THREE.MeshStandardMaterial({ color: 0xb98542, roughness: 0.82 });
    const eyeMaterial = new THREE.MeshStandardMaterial({ color: 0x17130f, roughness: 0.42 });

    const body = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 8), feather);
    body.scale.set(0.82, 0.78, 1.35);
    body.castShadow = true;
    bird.add(body);
    const breast = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), breastMaterial);
    breast.position.set(0, -0.055, 0.09);
    breast.scale.set(0.85, 0.9, 0.9);
    bird.add(breast);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), feather);
    head.position.set(0, 0.11, 0.22);
    bird.add(head);

    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.19, 6), beakMaterial);
    beak.rotation.x = Math.PI / 2;
    beak.position.set(0, 0.075, 0.37);
    bird.add(beak);
    for (const side of [-1, 1]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 5), eyeMaterial);
        eye.position.set(side * 0.09, 0.14, 0.265);
        bird.add(eye);
    }

    const wings = [];
    for (const side of [-1, 1]) {
        const wing = new THREE.Group();
        wing.position.set(side * 0.09, 0.04, -0.015);
        const featherShape = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), feather);
        featherShape.position.x = side * 0.19;
        featherShape.scale.set(1.8, 0.28, 0.62);
        wing.add(featherShape);
        bird.add(wing);
        wings.push({ node: wing, side });

        const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.13, 5), beakMaterial);
        foot.position.set(side * 0.055, -0.2, -0.015);
        bird.add(foot);
    }
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.32, 5), feather);
    tail.rotation.x = -Math.PI / 2;
    tail.position.set(0, -0.015, -0.24);
    bird.add(tail);

    bird.position.set(x, 4 + Math.random() * 5, z);
    scene.add(bird);
    const birdState = {
        node: bird, x, z, baseY: bird.position.y, heading: Math.random() * Math.PI * 2,
        phase: Math.random() * 6, wings
    };
    birds.push(birdState);
    registerAnimalTarget(bird, 'bird', 1).simulation = birdState;
}

function populateWildlife() {
    for (let groupIndex = 0; groupIndex < 2; groupIndex++) {
        const point = randomForestPosition(20);
        const group = {
            id: groupIndex,
            members: [],
            anchorX: point.x,
            anchorZ: point.z
        };
        deerGroups.push(group);
        const groupSize = 2 + Math.floor(Math.random() * 7);
        for (let i = 0; i < groupSize; i++) {
            const angle = Math.random() * Math.PI * 2;
            const radius = 2 + Math.random() * 5;
            const member = createDeer(
                point.x + Math.cos(angle) * radius,
                point.z + Math.sin(angle) * radius,
                i % 3 === 0
            );
            member.group = group;
            member.groupIndex = i;
            group.members.push(member);
        }
    }
    for (let packIndex = 0; packIndex < 2; packIndex++) {
        const point = randomForestPosition(30);
        const pack = {
            id: packIndex,
            members: [],
            anchorX: point.x,
            anchorZ: point.z,
            targetX: point.x,
            targetZ: point.z,
            alertedUntil: 0,
            nextDecision: elapsed + 2 + Math.random() * 4,
            attackReadyAt: 0,
            nextHowl: elapsed + 18 + Math.random() * 18,
            nextGrowl: 0,
            lastDeerAlert: 0
        };
        wolfPacks.push(pack);
        const packSize = 2 + Math.floor(Math.random() * 4);
        for (let i = 0; i < packSize; i++) {
            const angle = Math.random() * Math.PI * 2;
            const radius = 2 + Math.random() * 4;
            createWolf(
                point.x + Math.cos(angle) * radius,
                point.z + Math.sin(angle) * radius
            );
            const member = wolves[wolves.length - 1];
            member.pack = pack;
            member.packIndex = i;
            pack.members.push(member);
        }
    }
    for (let i = 0; i < 10; i++) {
        const point = randomForestPosition();
        createFox(point.x, point.z);
    }
    for (let i = 0; i < 16; i++) {
        const point = randomForestPosition();
        createRabbit(point.x, point.z);
    }
    for (let i = 0; i < 16; i++) {
        const point = randomForestPosition();
        createBird(point.x, point.z);
    }
}

function setupOutfit() {
    const preview = document.querySelector('.sprite-preview');
    const colorOptions = document.querySelectorAll('.color-option');

    colorOptions.forEach(option => {
        option.style.setProperty('--swatch-color', option.dataset.color);
        option.addEventListener('click', () => {
            preview.style.setProperty('--sprite-color', option.dataset.color);
            colorOptions.forEach(colorOption => {
                const selected = colorOption === option;
                colorOption.classList.toggle('selected', selected);
                colorOption.setAttribute('aria-pressed', String(selected));
            });
        });
    });
}

function showToast(message) {
    toast.textContent = message;
    toast.classList.add('visible');
    window.clearTimeout(toastTimeout);
    toastTimeout = window.setTimeout(() => toast.classList.remove('visible'), 2200);
}

function showDayAnnouncement() {
    window.clearTimeout(dayAnnouncementTimeout);
    window.clearTimeout(dayAnnouncementHideTimeout);
    dayAnnouncement.hidden = false;
    dayAnnouncement.classList.remove('visible', 'fading');
    window.requestAnimationFrame(() => {
        if (gameStarted) dayAnnouncement.classList.add('visible');
    });
    dayAnnouncementTimeout = window.setTimeout(() => {
        dayAnnouncement.classList.remove('visible');
        dayAnnouncement.classList.add('fading');
        dayAnnouncementHideTimeout = window.setTimeout(() => {
            dayAnnouncement.hidden = true;
            dayAnnouncement.classList.remove('fading');
        }, 1600);
    }, 30000);
}

function hideDayAnnouncement() {
    window.clearTimeout(dayAnnouncementTimeout);
    window.clearTimeout(dayAnnouncementHideTimeout);
    dayAnnouncement.hidden = true;
    dayAnnouncement.classList.remove('visible', 'fading');
}

function startAmbience() {
    if (!settings.soundEnabled) return;

    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    if (!audioContext) {
        audioContext = new AudioContext();
        const buffer = audioContext.createBuffer(1, audioContext.sampleRate * 2, audioContext.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * 0.16;
        windSource = audioContext.createBufferSource();
        windSource.buffer = buffer;
        windSource.loop = true;

        const filter = audioContext.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 420;
        ambienceGain = audioContext.createGain();
        ambienceGain.gain.value = 0.12;
        rainGain = audioContext.createGain();
        rainGain.gain.value = 0;
        windSource.connect(filter);
        filter.connect(ambienceGain);
        ambienceGain.connect(audioContext.destination);
        windSource.start();

        const rain = audioContext.createBufferSource();
        rain.buffer = buffer;
        rain.loop = true;
        const rainFilter = audioContext.createBiquadFilter();
        rainFilter.type = 'highpass';
        rainFilter.frequency.value = 900;
        rain.connect(rainFilter);
        rainFilter.connect(rainGain);
        rainGain.connect(audioContext.destination);
        rain.start();
    }
    audioContext.resume();
}

function updateAudio(isRaining) {
    if (!audioContext || !settings.soundEnabled) return;
    const target = isRaining ? 0.1 : 0;
    rainGain.gain.setTargetAtTime(target, audioContext.currentTime, 0.8);
}

function playTone(frequency = 520) {
    if (!audioContext || !settings.soundEnabled) return;
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.055, audioContext.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + 0.12);
    oscillator.connect(gain);
    gain.connect(audioContext.destination);
    oscillator.start();
    oscillator.stop(audioContext.currentTime + 0.13);
}

function playFireCrackle() {
    if (!audioContext || !settings.soundEnabled) return;
    const now = audioContext.currentTime;
    const source = audioContext.createBufferSource();
    const buffer = audioContext.createBuffer(1, Math.floor(audioContext.sampleRate * 0.09), audioContext.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * 0.12;
    source.buffer = buffer;
    const filter = audioContext.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 1200;
    const gain = audioContext.createGain();
    gain.gain.setValueAtTime(0.018, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(audioContext.destination);
    source.start(now);
    source.stop(now + 0.09);
}

const rainCount = 500;
const rainPositions = new Float32Array(rainCount * 2 * 3);
const rainGeometry = new THREE.BufferGeometry();
rainGeometry.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
const rainMaterial = new THREE.LineBasicMaterial({ color: 0xaac7d2, transparent: true, opacity: 0.32 });
const rainLines = new THREE.LineSegments(rainGeometry, rainMaterial);
rainLines.visible = false;
scene.add(rainLines);

function updateRain(delta, isRaining) {
    rainLines.visible = isRaining;
    if (!isRaining) return;

    for (let i = 0; i < rainCount; i++) {
        const index = i * 6;
        let x = rainPositions[index];
        let y = rainPositions[index + 1] - delta * 26;
        let z = rainPositions[index + 2];
        if (y < 0 || !Number.isFinite(y)) {
            x = camera.position.x + (Math.random() - 0.5) * 42;
            y = 12 + Math.random() * 28;
            z = camera.position.z + (Math.random() - 0.5) * 42;
        }
        rainPositions[index] = x;
        rainPositions[index + 1] = y;
        rainPositions[index + 2] = z;
        rainPositions[index + 3] = x + 0.12;
        rainPositions[index + 4] = y - 0.65;
        rainPositions[index + 5] = z;
    }
    rainGeometry.attributes.position.needsUpdate = true;
}

function updateDayAndWeather() {
    const cycleLength = DAY_DURATION + NIGHT_DURATION;
    const cycleTime = elapsed % cycleLength;
    const duskProgress = THREE.MathUtils.clamp(
        (cycleTime - (DAY_DURATION - LIGHT_TRANSITION_DURATION)) / LIGHT_TRANSITION_DURATION,
        0,
        1
    );
    const dawnProgress = THREE.MathUtils.clamp(
        (cycleTime - DAY_DURATION - (NIGHT_DURATION - LIGHT_TRANSITION_DURATION)) / LIGHT_TRANSITION_DURATION,
        0,
        1
    );
    const daylight = cycleTime < DAY_DURATION
        ? 1 - THREE.MathUtils.smoothstep(duskProgress, 0, 1)
        : THREE.MathUtils.smoothstep(dawnProgress, 0, 1);
    const sunHeight = daylight * 2 - 1;
    const sunAngle = cycleTime / cycleLength * Math.PI * 2;
    sunlight.position.set(Math.cos(sunAngle) * 80, sunHeight * 95, 25);
    sunlight.intensity = 0.08 + daylight * 2.3;
    sunlight.color.setRGB(1, 0.79 + daylight * 0.14, 0.62 + daylight * 0.32);
    hemisphereLight.intensity = 0.24 + daylight * 1.05;
    scene.background.copy(nightColor).lerp(dayColor, 0.32 + daylight * 0.68);
    scene.fog.color.copy(scene.background);
    scene.fog.near = 26;
    scene.fog.far = 100 + daylight * 55;
    renderer.toneMappingExposure = 0.78 + daylight * 0.34;

    const weatherCycle = elapsed % 240;
    const isRaining = weatherCycle > 145 && weatherCycle < 205;
    const isFoggy = weatherCycle > 95 && weatherCycle < 145;
    const weatherLabel = isRaining ? 'RAIN' : isFoggy ? 'FOG' : weatherCycle > 205 ? 'SUNNY' : 'CLOUDY';
    const weatherLight = isRaining ? 0.72 : isFoggy ? 0.82 : weatherCycle > 205 ? 1 : 0.91;
    sunlight.intensity *= weatherLight;
    hemisphereLight.intensity *= weatherLight;
    if (isFoggy) {
        scene.fog.near = 10;
        scene.fog.far = 48;
    }
    updateAudio(isRaining);

    const day = Math.floor(elapsed / cycleLength) + 1;
    const isDusk = cycleTime >= DAY_DURATION - LIGHT_TRANSITION_DURATION && cycleTime < DAY_DURATION;
    const isDawn = cycleTime >= cycleLength - LIGHT_TRANSITION_DURATION;
    const timeLabel = cycleTime < DAY_DURATION
        ? (isDusk ? 'DUSK' : 'DAYLIGHT')
        : (isDawn ? 'DAWN' : 'NIGHT');
    document.querySelector('#world-status').textContent =
        `DAY ${day} · ${timeLabel} · ${weatherLabel}`;
    dayAnnouncementDay.textContent = `DAY ${day}`;
    dayAnnouncementInfo.textContent = `${timeLabel} · ${weatherLabel}`;
    return isRaining;
}

function createHeldTools() {
    toolAssembly = new THREE.Group();
    const handleMaterial = new THREE.MeshStandardMaterial({ color: 0x684a2d, roughness: 0.92 });
    const steelMaterial = new THREE.MeshStandardMaterial({ color: 0x969b91, roughness: 0.48, metalness: 0.38 });
    const handleGeometry = new THREE.CylinderGeometry(0.035, 0.05, 0.72, 8);

    const axe = new THREE.Group();
    const axeHandle = new THREE.Mesh(handleGeometry, handleMaterial);
    axeHandle.position.y = -0.31;
    axe.add(axeHandle);
    const axeShape = new THREE.Shape();
    axeShape.moveTo(-0.02, -0.13);
    axeShape.lineTo(0.22, -0.17);
    axeShape.lineTo(0.39, -0.04);
    axeShape.lineTo(0.39, 0.04);
    axeShape.lineTo(0.22, 0.17);
    axeShape.lineTo(-0.02, 0.13);
    axeShape.closePath();
    const axeHead = new THREE.Mesh(
        new THREE.ExtrudeGeometry(axeShape, { depth: 0.07, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.025, bevelSegments: 1 }),
        steelMaterial
    );
    axeHead.position.set(0.015, 0.04, -0.035);
    axe.add(axeHead);

    const pickaxe = new THREE.Group();
    const pickHandle = new THREE.Mesh(handleGeometry, handleMaterial);
    pickHandle.position.y = -0.31;
    pickaxe.add(pickHandle);
    const pickHead = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.52, 8), steelMaterial);
    pickHead.rotation.z = Math.PI / 2;
    pickHead.position.set(0, 0.055, 0);
    pickaxe.add(pickHead);
    for (const side of [-1, 1]) {
        const point = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.2, 7), steelMaterial);
        point.rotation.z = side * Math.PI / 2;
        point.position.set(side * 0.34, 0.055, 0);
        pickaxe.add(point);
    }

    const flashlight = new THREE.Group();
    const bodyMaterial = new THREE.MeshStandardMaterial({ color: 0x252923, roughness: 0.48, metalness: 0.25 });
    const flashlightBody = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.09, 0.38, 12), bodyMaterial);
    flashlightBody.rotation.x = Math.PI / 2;
    flashlight.add(flashlightBody);
    const lens = new THREE.Mesh(
        new THREE.CircleGeometry(0.082, 16),
        new THREE.MeshBasicMaterial({ color: 0xeaf6c5 })
    );
    lens.position.z = -0.195;
    flashlight.add(lens);
    flashlightLight = new THREE.SpotLight(0xfff1bd, 0, 22, Math.PI / 7, 0.5, 1.2);
    flashlightLight.position.set(0, 0, 0);
    flashlightLight.target.position.set(0, 0, -8);
    flashlight.add(flashlightLight);
    flashlight.add(flashlightLight.target);

    toolAssembly.add(axe, pickaxe, flashlight);
    toolAssembly.userData.axe = axe;
    toolAssembly.userData.pickaxe = pickaxe;
    toolAssembly.userData.flashlight = flashlight;
    toolAssembly.position.set(0.38, -0.36, -0.78);
    toolAssembly.rotation.set(-0.35, -0.13, -0.12);
    toolAssembly.scale.setScalar(0.84);
    toolAssembly.visible = false;
    camera.add(toolAssembly);
}

function getLookedAtTarget() {
    scene.updateMatrixWorld(true);
    camera.updateMatrixWorld(true);
    interactionRaycaster.setFromCamera(screenCenter, camera);
    interactionRaycaster.far = 4.5;
    const intersection = interactionRaycaster.intersectObjects(interactiveMeshes, false)
        .find(hit => hit.object.userData.resourceTarget?.active);
    if (!intersection) return { target: null, distance: Infinity };
    return {
        target: intersection.object.userData.resourceTarget,
        distance: intersection.distance
    };
}

function updateInteractionHint() {
    if (elapsed - lastHintUpdate < 0.12) return;
    lastHintUpdate = elapsed;
    const lookedAt = getLookedAtTarget();
    lookedAtTarget = lookedAt.distance <= 4.5 ? lookedAt.target : null;
    lookedAtDistance = lookedAt.distance;
    const pondDistance = Math.hypot(player.x - 25, player.z - 8);
    const hint = document.querySelector('#interaction-hint');

    if (lookedAtTarget?.kind === 'tree') {
        const hits = lookedAtTarget.maxHealth - lookedAtTarget.health;
        hint.textContent = `Select axe (1) and press E to chop (${hits}/${lookedAtTarget.maxHealth} hits).`;
    } else if (lookedAtTarget?.kind === 'rock') {
        const hits = lookedAtTarget.maxHealth - lookedAtTarget.health;
        hint.textContent = `Select pickaxe (2) and press E to mine (${hits}/${lookedAtTarget.maxHealth} hits).`;
    } else if (lookedAtTarget?.kind === 'pickup') {
        const pickup = lookedAtTarget;
        if (pickup.type === 'wood') {
            const name = pickup.subtype === 'pile' ? 'wood pile' : `${pickup.subtype}`;
            hint.textContent = `Press E to collect ${name} (+${pickup.amount} wood).`;
        } else if (pickup.type === 'stone') {
            hint.textContent = 'Press E to collect pebble (+1 stone).';
        } else if (pickup.type === 'flint') {
            hint.textContent = 'Press E to collect flint (+1).';
        } else if (pickup.type === 'meat') {
            hint.textContent = `Press E to collect raw meat (+${pickup.amount}).`;
        } else if (pickup.type === 'berries') {
            hint.textContent = `Press E to collect berries (+${pickup.amount}).`;
        } else {
            hint.textContent = 'Press E to collect supplies.';
        }
    } else if (lookedAtTarget?.kind === 'campfire') {
        hint.textContent = 'Press E to cook raw meat at the campfire.';
    } else if (lookedAtTarget?.kind === 'buildingDoor') {
        hint.textContent = `Press E to ${lookedAtTarget.building.targetOpen ? 'close' : 'open'} the ${lookedAtTarget.building.type === 'gate' ? 'gate' : 'door'}.`;
    } else if (['deer', 'wolf', 'fox', 'rabbit', 'bird'].includes(lookedAtTarget?.kind)) {
        hint.textContent = `Select axe (1) and press E to scare off or hunt ${lookedAtTarget.kind} (${lookedAtTarget.health} health).`;
    } else if (pondDistance < 8) {
        hint.textContent = 'Press E to fill your water supply at the stream.';
    } else {
        hint.textContent = 'Explore the forest and gather supplies.';
    }
}

function playToolSound(kind, breaking = false) {
    if (!audioContext || !settings.soundEnabled) return;
    const now = audioContext.currentTime;
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    const filter = audioContext.createBiquadFilter();
    oscillator.type = kind === 'rock' ? 'triangle' : 'sawtooth';
    oscillator.frequency.setValueAtTime(kind === 'rock' ? 230 : 145, now);
    oscillator.frequency.exponentialRampToValueAtTime(kind === 'rock' ? 82 : 58, now + 0.11);
    filter.type = 'lowpass';
    filter.frequency.value = kind === 'rock' ? 1100 : 650;
    gain.gain.setValueAtTime(breaking ? 0.17 : 0.105, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    oscillator.connect(filter);
    filter.connect(gain);
    gain.connect(audioContext.destination);
    oscillator.start(now);
    oscillator.stop(now + 0.15);
}

function updateToolSwing(delta) {
    if (!toolAssembly) return;
    const hasFlashlight = inventory.flashlight > 0;
    toolAssembly.visible = gameStarted && (selectedSlot <= 1 || (selectedSlot === 2 && hasFlashlight));
    toolAssembly.userData.axe.visible = selectedSlot === 0;
    toolAssembly.userData.pickaxe.visible = selectedSlot === 1;
    toolAssembly.userData.flashlight.visible = selectedSlot === 2 && hasFlashlight;
    if (selectedSlot !== 2 || !hasFlashlight) flashlightOn = false;
    flashlightLight.intensity = flashlightOn ? 3.2 : 0;
    if (swingProgress < 1) {
        swingProgress = Math.min(1, swingProgress + delta / 0.34);
        const swing = Math.sin(swingProgress * Math.PI);
        toolAssembly.rotation.x = -0.35 - swing * 0.9;
        toolAssembly.rotation.z = -0.12 + swing * 0.3;
    } else {
        toolAssembly.rotation.x = THREE.MathUtils.damp(toolAssembly.rotation.x, -0.35, 10, delta);
        toolAssembly.rotation.z = THREE.MathUtils.damp(toolAssembly.rotation.z, -0.12, 10, delta);
    }
}

function damageResource(target) {
    if (!target?.active || (target.kind !== 'tree' && target.kind !== 'rock')) return;
    if ((target.kind === 'tree' && selectedSlot !== 0) || (target.kind === 'rock' && selectedSlot !== 1)) {
        showToast(target.kind === 'tree' ? 'Select the axe (slot 1)' : 'Select the pickaxe (slot 2)');
        return;
    }
    swingProgress = 0;
    playToolSound(target.kind);
    target.health--;
    const damage = 1 - target.health / target.maxHealth;

    if (target.kind === 'tree') {
        target.materials[0].color.copy(target.baseColors[0]).lerp(new THREE.Color(0x392c22), damage * 0.55);
        target.materials[1].color.copy(target.baseColors[1]).lerp(new THREE.Color(0x273b2c), damage * 0.25);
        if (target.health <= 0) {
            target.active = false;
            target.collider.active = false;
            target.fallingTime = 0;
            target.fallDirection = player.x <= target.x ? 1 : -1;
            lookedAtTarget = null;
            showToast('Tree falling...');
            playToolSound('wood', true);
        } else {
            showToast(`Chop... ${target.health} more hit${target.health === 1 ? '' : 's'}`);
        }
    } else {
        target.material.color.copy(new THREE.Color(0x77796f)).lerp(new THREE.Color(0x4b4d48), damage * 0.58);
        if (target.health <= 0) {
            target.active = false;
            target.collider.active = false;
            target.breakingTime = 0;
            lookedAtTarget = null;
            showToast('Rock shattered!');
            playToolSound('rock', true);
        } else {
            showToast(`Mining... ${target.health} more hit${target.health === 1 ? '' : 's'}`);
        }
    }
}

function collectTarget(target) {
    if (!target?.active || target.kind !== 'pickup') return false;
    target.active = false;
    target.collected = true;
    scene.remove(target.node);
    inventory[target.type] += target.amount;
    const label = target.type === 'wood'
        ? `${target.amount} wood`
        : target.type === 'stone'
            ? '1 stone'
            : target.type === 'flint'
                ? '1 flint'
                : target.type === 'meat'
                    ? `${target.amount} raw meat`
                    : `${target.amount} berries`;
    showToast(`Collected ${label}`);
    playTone(target.type === 'stone' ? 350 : 540);
    updateHud();
    return true;
}

function damageAnimal(target) {
    if (!target?.active || target.defeated) return;
    if (selectedSlot !== 0) {
        showToast('Select the axe (slot 1)');
        return;
    }
    target.health = Math.max(0, target.health - 10);
    swingProgress = 0;
    playToolSound('wood');
    if (target.kind === 'deer') {
        frightenDeerGroup(target, player.x, player.z);
    } else if (target.kind === 'wolf' && target.simulation && target.health > 0) {
        target.simulation.pack.alertedUntil = elapsed + 12;
    } else if (target.simulation && target.health > 0) {
        const state = target.simulation;
        const awayX = state.x - player.x;
        const awayZ = state.z - player.z;
        const length = Math.max(0.01, Math.hypot(awayX, awayZ));
        state.targetX = THREE.MathUtils.clamp(state.x + awayX / length * 18, -195, 195);
        state.targetZ = THREE.MathUtils.clamp(state.z + awayZ / length * 18, -195, 195);
        state.nextDecision = elapsed + 4;
        state.fleeing = true;
    }
    if (target.health <= 0) {
        target.defeated = true;
        target.active = false;
        target.animal.visible = false;
        if (!target.meatDropped) {
            target.meatDropped = true;
            const x = target.kind === 'deer' ? target.x : target.animal.position.x;
            const z = target.kind === 'deer' ? target.z : target.animal.position.z;
            createPickup('meat', x, z, 'raw', target.meatAmount);
        }
        showToast('Animal defeated — raw meat dropped nearby');
    } else {
        showToast(`${target.kind} health ${target.health}/${target.maxHealth}`);
    }
}

function collectNearby() {
    if (lookedAtTarget?.active && lookedAtDistance <= 4.5) {
        if (lookedAtTarget.kind === 'buildingDoor') {
            toggleBuildingDoor(lookedAtTarget);
            return;
        }
        if (lookedAtTarget.kind === 'campfire') {
            openBackpack('crafting', true);
            return;
        }
        if (['deer', 'wolf', 'fox', 'rabbit', 'bird'].includes(lookedAtTarget.kind)) {
            damageAnimal(lookedAtTarget);
            return;
        }
        if (lookedAtTarget.kind === 'tree' || lookedAtTarget.kind === 'rock') {
            damageResource(lookedAtTarget);
            return;
        }
        if (collectTarget(lookedAtTarget)) {
            lookedAtTarget = null;
            return;
        }
    }

    const pondDistance = Math.hypot(player.x - 25, player.z - 8);
    if (pondDistance < 8 && inventory.water < 6) {
        inventory.water = Math.min(6, inventory.water + 1);
        showToast('Collected fresh water');
        playTone(680);
        updateHud();
        return;
    }

    showToast('Look directly at a resource to interact');
}

function updateHud() {
    for (const name of ['health', 'hunger', 'thirst', 'stamina']) {
        const meter = document.querySelector(`#${name}-meter`);
        meter.style.width = `${THREE.MathUtils.clamp(survival[name], 0, 100)}%`;
        meter.setAttribute('aria-valuenow', String(Math.round(survival[name])));
    }
    for (const name of ['wood', 'stone', 'berries', 'water', 'flint', 'meat', 'flashlight']) {
        document.querySelector(`#${name === 'berries' ? 'berry' : name}-count`).textContent = String(inventory[name]);
    }
    document.querySelector('#cooked-meat-count').textContent = String(inventory.cookedMeat);
    document.querySelector('#eat-button').disabled = inventory.berries === 0 ||
        (survival.hunger >= 100 && survival.health >= 100 && survival.stamina >= 100);
    document.querySelector('#eat-meat-button').disabled = inventory.cookedMeat === 0 ||
        (survival.hunger >= 100 && survival.health >= 100 && survival.stamina >= 100);
    document.querySelector('#drink-button').disabled = inventory.water === 0 || survival.thirst >= 100;
    document.querySelector('#craft-button').disabled =
        inventory.wood < 5 || inventory.stone < 3 || inventory.flint < 1 || Boolean(campfire);
    document.querySelector('#craft-flashlight-button').disabled =
        inventory.flint < 2 || inventory.wood < 1 || inventory.flashlight > 0;
    document.querySelector('#cook-meat-button').disabled = inventory.meat === 0 || !canCookAtCampfire;
    document.querySelector('#crafting-hint').textContent = canCookAtCampfire
        ? 'You are at the campfire. Cook your raw meat here.'
        : 'Interact with a campfire to cook meat.';
    document.querySelector('#equipment-flashlight-state').textContent =
        inventory.flashlight > 0 ? 'Ready to use' : 'Craft to unlock';
    document.querySelector('#slot-flashlight').textContent = inventory.flashlight > 0 ? 'FL' : '--';
    document.querySelector('#slot-flashlight-qty').textContent = inventory.flashlight > 0 ? '1' : '';
    document.querySelectorAll('.hotbar-slot').forEach((slot, index) => {
        slot.classList.toggle('selected', index === selectedSlot);
        slot.disabled = index === 2 ? inventory.flashlight === 0 : index === 3;
    });
    document.querySelectorAll('.equipment-option').forEach((option, index) => {
        option.classList.toggle('selected', index === selectedSlot);
        option.disabled = index === 2
            ? inventory.flashlight === 0
            : index === 3;
    });
    updateBuildingCounts();
}

function eatBerries() {
    if (inventory.berries < 1 ||
        (survival.hunger >= 100 && survival.health >= 100 && survival.stamina >= 100)) return;
    inventory.berries--;
    survival.hunger = Math.min(100, survival.hunger + 20);
    survival.health = Math.min(100, survival.health + 5);
    survival.stamina = Math.min(100, survival.stamina + 12);
    showToast('You ate a handful of berries');
    updateHud();
}

function eatMeat() {
    if (inventory.cookedMeat < 1 ||
        (survival.hunger >= 100 && survival.health >= 100 && survival.stamina >= 100)) return;
    inventory.cookedMeat--;
    survival.hunger = Math.min(100, survival.hunger + 42);
    survival.health = Math.min(100, survival.health + 24);
    survival.stamina = Math.min(100, survival.stamina + 30);
    showToast('You ate cooked meat and recovered');
    updateHud();
}

function cookMeat() {
    if (inventory.meat < 1) {
        showToast('You need raw meat to cook');
        return;
    }
    inventory.meat--;
    inventory.cookedMeat++;
    playTone(620);
    playFireCrackle();
    showToast('Cooked 1 meat');
    updateHud();
}

function craftFlashlight() {
    if (inventory.flashlight > 0) {
        showToast('You already have a flashlight');
        return;
    }
    if (inventory.flint < 2 || inventory.wood < 1) {
        showToast('Requires 2 flint and 1 wood');
        return;
    }
    inventory.flint -= 2;
    inventory.wood -= 1;
    inventory.flashlight = 1;
    selectedSlot = 2;
    showToast('Flashlight crafted');
    playTone(480);
    updateHud();
}

function drinkWater() {
    if (inventory.water < 1 || survival.thirst >= 100) return;
    inventory.water--;
    survival.thirst = Math.min(100, survival.thirst + 38);
    showToast('You drank some fresh water');
    updateHud();
}

function craftCampfire() {
    if (inventory.wood < 5 || inventory.stone < 3 || inventory.flint < 1) {
        showToast('Campfire requires 5 wood, 3 stone and 1 flint');
        return;
    }
    if (campfire) {
        showToast('You already have a campfire');
        return;
    }

    const forwardX = -Math.sin(yaw);
    const forwardZ = -Math.cos(yaw);
    const x = player.x + forwardX * 2.8;
    const z = player.z + forwardZ * 2.8;
    const nearPond = Math.hypot(x - 25, z - 8) < 8;
    const blocked = colliders.some(collider => {
        if (collider.active === false) return false;
        if (collider.halfX !== undefined) {
            return Math.abs(x - collider.x) < collider.halfX + 0.8 &&
                Math.abs(z - collider.z) < collider.halfZ + 0.8;
        }
        return Math.hypot(x - collider.x, z - collider.z) < collider.radius + 0.8;
    });
    if (nearPond || blocked) {
        showToast('Choose a clear, dry patch of ground to place the campfire');
        return;
    }

    inventory.wood -= 5;
    inventory.stone -= 3;
    inventory.flint -= 1;
    createCampfireAt(x, z);
    showToast('Campfire crafted — keep warm nearby');
    playTone(430);
    playFireCrackle();
    updateHud();
}

function createCampfireAt(x, z) {
    campfire = new THREE.Group();

    for (let i = 0; i < 3; i++) {
        const log = new THREE.Mesh(
            new THREE.CylinderGeometry(0.11, 0.13, 1.25, 7),
            materials.woodPickup
        );
        log.rotation.z = Math.PI / 2;
        log.rotation.y = (i * Math.PI) / 3;
        log.position.y = 0.14 + i * 0.05;
        campfire.add(log);
    }

    const flame = new THREE.Mesh(
        new THREE.ConeGeometry(0.34, 0.9, 7),
        new THREE.MeshBasicMaterial({ color: 0xff9a38 })
    );
    flame.name = 'flame';
    flame.position.y = 0.66;
    campfire.add(flame);
    const innerFlame = new THREE.Mesh(
        new THREE.ConeGeometry(0.18, 0.55, 6),
        new THREE.MeshBasicMaterial({ color: 0xffd26a })
    );
    innerFlame.name = 'inner-flame';
    innerFlame.position.y = 0.47;
    campfire.add(innerFlame);

    const ember = new THREE.PointLight(0xff8133, 1.8, 13);
    ember.position.y = 1.15;
    campfire.add(ember);
    campfireTarget = { kind: 'campfire', active: true, node: campfire };
    campfire.traverse(mesh => {
        if (mesh.isMesh) {
            mesh.userData.resourceTarget = campfireTarget;
            interactiveMeshes.push(mesh);
        }
    });
    campfire.position.set(x, 0, z);
    scene.add(campfire);
    campfireLight = ember;
    lastFireSound = elapsed - 4;
    campfireCollider = { x, z, radius: 0.75, active: true };
    colliders.push(campfireCollider);
}

function updateSurvival(delta, sprinting) {
    survival.hunger = Math.max(0, survival.hunger - delta * 0.075);
    survival.thirst = Math.max(0, survival.thirst - delta * 0.12);

    if (sprinting && player.grounded) {
        survival.stamina = Math.max(0, survival.stamina - delta * 29);
    } else {
        survival.stamina = Math.min(100, survival.stamina + delta * 18);
    }

    if (survival.hunger <= 0 || survival.thirst <= 0) {
        survival.health = Math.max(0, survival.health - delta * 1.8);
    }
    if (campfire && Math.hypot(player.x - campfire.position.x, player.z - campfire.position.z) < 5) {
        survival.health = Math.min(100, survival.health + delta * 0.35);
    }

    if (survival.health <= 0 && gameStarted) {
        returnToMenu();
        document.querySelector('.menu-copy').textContent =
            'Your strength ran out. Gather food and water to survive longer.';
        playButton.textContent = 'TRY AGAIN';
    }

    updateHud();
}

function movePlayer(delta) {
    if (buildMode) {
        camera.position.set(player.x, player.eyeHeight, player.z);
        camera.rotation.set(pitch, yaw, 0, 'YXZ');
        return false;
    }
    const forward = Number(keys.has('KeyW')) - Number(keys.has('KeyS'));
    const strafe = Number(keys.has('KeyD')) - Number(keys.has('KeyA'));
    const movement = new THREE.Vector2(strafe, forward);
    if (movement.lengthSq() > 1) movement.normalize();

    const wantsSprint = keys.has('ShiftLeft') || keys.has('ShiftRight');
    const sprinting = wantsSprint && forward > 0 && survival.stamina > 0;
    const speed = sprinting ? 8.2 : 4.8;
    const directionX = Math.cos(yaw) * movement.x - Math.sin(yaw) * movement.y;
    const directionZ = -Math.sin(yaw) * movement.x - Math.cos(yaw) * movement.y;
    const nextX = THREE.MathUtils.clamp(player.x + directionX * speed * delta, -205, 205);
    const nextZ = THREE.MathUtils.clamp(player.z + directionZ * speed * delta, -205, 205);

    const blocked = colliders.some(collider => {
        if (collider.active === false) return false;
        if (collider.halfX !== undefined) {
            return Math.abs(nextX - collider.x) < collider.halfX + 0.28 &&
                Math.abs(nextZ - collider.z) < collider.halfZ + 0.28;
        }
        return Math.hypot(nextX - collider.x, nextZ - collider.z) < collider.radius;
    });
    if (!blocked) {
        player.x = nextX;
        player.z = nextZ;
    }

    if (keys.has('Space') && player.grounded) {
        player.verticalVelocity = 6.3;
        player.grounded = false;
    }
    if (!player.grounded) {
        player.verticalVelocity -= 18 * delta;
        player.eyeHeight += player.verticalVelocity * delta;
        if (player.eyeHeight <= 1.7) {
            player.eyeHeight = 1.7;
            player.verticalVelocity = 0;
            player.grounded = true;
        }
    }

    camera.position.set(player.x, player.eyeHeight, player.z);
    camera.rotation.set(pitch, yaw, 0, 'YXZ');
    return sprinting && movement.lengthSq() > 0;
}

function addTreeStump(target) {
    const stump = new THREE.Group();
    const stumpMaterial = materials.barkLight.clone();
    const base = new THREE.Mesh(
        new THREE.CylinderGeometry(0.48 * target.scale, 0.52 * target.scale, 0.3 * target.scale, 9),
        stumpMaterial
    );
    base.position.y = 0.15 * target.scale;
    base.castShadow = true;
    stump.add(base);

    const cut = new THREE.Mesh(
        new THREE.CylinderGeometry(0.43 * target.scale, 0.46 * target.scale, 0.035 * target.scale, 9),
        new THREE.MeshStandardMaterial({ color: 0xb08b5e, roughness: 1 })
    );
    cut.position.y = 0.31 * target.scale;
    stump.add(cut);
    stump.position.set(target.x, 0, target.z);
    scene.add(stump);
    target.stump = stump;
}

function addRockFragments(target) {
    const fragments = new THREE.Group();
    const fragmentMaterial = materials.rock.clone();
    for (let i = 0; i < 4; i++) {
        const fragment = new THREE.Mesh(new THREE.DodecahedronGeometry(0.16 + Math.random() * 0.08, 0), fragmentMaterial);
        const angle = (i / 4) * Math.PI * 2;
        const radius = 0.48 + Math.random() * 0.25;
        fragment.position.set(Math.cos(angle) * radius, 0.12, Math.sin(angle) * radius);
        fragment.scale.y = 0.72;
        fragment.rotation.set(Math.random(), Math.random() * Math.PI, Math.random());
        fragment.castShadow = true;
        fragments.add(fragment);
    }
    fragments.position.set(target.x, 0, target.z);
    scene.add(fragments);
    target.fragments = fragments;
}

function restoreHarvestables() {
    for (const target of resourceTargets) {
        if (target.kind === 'pickup') {
            target.active = true;
            target.collected = false;
            scene.add(target.node);
            continue;
        }

        target.active = true;
        target.health = target.maxHealth;
        target.collider.active = true;
        target.node.visible = true;
        target.node.rotation.set(0, 0, 0);
        if (target.kind === 'tree') {
            target.node.scale.setScalar(target.scale);
            target.materials.forEach((material, index) => material.color.copy(target.baseColors[index]));
            if (target.stump) scene.remove(target.stump);
            target.stump = null;
            target.fallingTime = null;
            target.state = 'standing';
        } else {
            target.material.color.copy(target.baseColor);
            target.node.scale.setScalar(1);
            if (target.fragments) scene.remove(target.fragments);
            target.fragments = null;
            target.breakingTime = null;
        }
    }
}

function updateSmallAnimal(animal, delta, speed, hostile) {
    if (animal.node.userData.resourceTarget?.defeated) return;
    if (animal.fleeing && elapsed < animal.nextDecision) {
        speed *= 2.2;
    } else if (animal.fleeing) {
        animal.fleeing = false;
        animal.nextDecision = elapsed;
    }
    const playerDistance = Math.hypot(player.x - animal.x, player.z - animal.z);
    if (hostile && gameStarted && playerDistance < 18 && !animal.fleeing) {
        animal.targetX = player.x;
        animal.targetZ = player.z;
        if (playerDistance < 1.25) {
            survival.health = Math.max(0, survival.health - delta * 5);
        }
    } else if (!animal.pack && elapsed >= animal.nextDecision) {
        const angle = Math.random() * Math.PI * 2;
        const radius = 4 + Math.random() * 12;
        animal.targetX = THREE.MathUtils.clamp(animal.x + Math.cos(angle) * radius, -195, 195);
        animal.targetZ = THREE.MathUtils.clamp(animal.z + Math.sin(angle) * radius, -195, 195);
        animal.nextDecision = elapsed + 3 + Math.random() * 5;
    }
    const dx = animal.targetX - animal.x;
    const dz = animal.targetZ - animal.z;
    const distance = Math.hypot(dx, dz);
    let currentSpeed = 0;
    if (distance > 0.25) {
        const step = Math.min(distance, speed * delta);
        const nextX = animal.x + dx / distance * step;
        const nextZ = animal.z + dz / distance * step;
        if (canAnimalMove(nextX, nextZ, 0.38)) {
            animal.x = nextX;
            animal.z = nextZ;
            currentSpeed = delta > 0 ? step / delta : 0;
        } else {
            animal.targetX = animal.x;
            animal.targetZ = animal.z;
        }
        const targetHeading = Math.atan2(dx, dz);
        let headingDelta = THREE.MathUtils.euclideanModulo(targetHeading - animal.heading + Math.PI, Math.PI * 2) - Math.PI;
        animal.heading += headingDelta * (1 - Math.exp(-delta * 4));
    }
    const stride = Math.min(1, currentSpeed / speed);
    const gaitRate = animal.kind === 'rabbit' ? 8 : 6 + currentSpeed * 1.5;
    animal.node.position.set(animal.x, 0, animal.z);
    animal.node.rotation.y = animal.heading;
    animal.legs.forEach(leg => {
        const gait = elapsed * gaitRate + leg.phase + animal.phase;
        leg.hip.rotation.x = Math.sin(gait) * 0.5 * stride;
        leg.knee.rotation.x = Math.max(0, Math.sin(gait + 0.65)) * 0.34 * stride;
    });
    animal.body.rotation.x = animal.kind === 'rabbit'
        ? -stride * 0.16
        : Math.PI / 2 + Math.sin(elapsed * 3 + animal.phase) * 0.025 * stride;
    animal.headPivot.rotation.x = Math.sin(elapsed * 1.7 + animal.phase) * 0.035;

    if (animal.kind === 'rabbit') {
        animal.node.position.y = Math.max(0, Math.sin(elapsed * gaitRate + animal.phase)) * 0.16 * stride;
        animal.earPivots.forEach((ear, index) => {
            ear.rotation.z = (index === 0 ? -1 : 1) * (0.12 + stride * 0.24 * Math.sin(elapsed * gaitRate + animal.phase));
        });
    } else {
        animal.tailPivot.rotation.y = Math.sin(elapsed * 2.4 + animal.phase) * 0.16;
    }
}

function canAnimalMove(x, z, radius) {
    if (buildings.some(foundation => foundation.type === 'foundation' &&
        ['north', 'south', 'east', 'west'].every(side => foundation.slots[side]) &&
        Math.abs(x - foundation.x) < 1.8 && Math.abs(z - foundation.z) < 1.8)) return false;
    return !colliders.some(collider => collider.active !== false && collider.blocksAnimals &&
        Math.abs(x - collider.x) < collider.halfX + radius &&
        Math.abs(z - collider.z) < collider.halfZ + radius);
}

function frightenDeerGroup(deerTarget, threatX, threatZ) {
    const members = deerTarget.group?.members ?? [deerTarget];
    for (const member of members) {
        if (member.defeated) continue;
        const awayX = member.x - threatX;
        const awayZ = member.z - threatZ;
        const length = Math.max(0.01, Math.hypot(awayX, awayZ));
        const spread = (member.groupIndex ?? 0) * 0.65;
        const angle = Math.atan2(awayZ, awayX) + spread;
        member.targetX = THREE.MathUtils.clamp(member.x + Math.cos(angle) * 22, -195, 195);
        member.targetZ = THREE.MathUtils.clamp(member.z + Math.sin(angle) * 22, -195, 195);
        member.fleeUntil = elapsed + 7;
        member.nextDecision = member.fleeUntil;
        member.fleeing = true;
    }
}

function playWolfCall(howling, x, z) {
    if (!audioContext || !settings.soundEnabled) return;
    const now = audioContext.currentTime;
    const distance = Math.hypot(player.x - x, player.z - z);
    const volume = Math.max(0.08, 1 - distance / 90);
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    const filter = audioContext.createBiquadFilter();
    oscillator.type = howling ? 'triangle' : 'sawtooth';
    oscillator.frequency.setValueAtTime(howling ? 310 : 145, now);
    oscillator.frequency.exponentialRampToValueAtTime(howling ? 190 : 82, now + (howling ? 1.1 : 0.38));
    filter.type = 'lowpass';
    filter.frequency.value = howling ? 620 : 360;
    gain.gain.setValueAtTime((howling ? 0.045 : 0.035) * volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (howling ? 1.15 : 0.42));
    oscillator.connect(filter);
    filter.connect(gain);
    gain.connect(audioContext.destination);
    oscillator.start(now);
    oscillator.stop(now + (howling ? 1.2 : 0.45));
}

function updateWolfPacks(delta) {
    for (const pack of wolfPacks) {
        const members = pack.members.filter(member => !member.node.userData.resourceTarget?.defeated);
        if (!members.length) continue;
        const centerX = members.reduce((sum, member) => sum + member.x, 0) / members.length;
        const centerZ = members.reduce((sum, member) => sum + member.z, 0) / members.length;
        const playerDistance = Math.hypot(player.x - centerX, player.z - centerZ);
        const wasAlerted = pack.alertedUntil > elapsed;

        if (gameStarted && playerDistance < 24) pack.alertedUntil = elapsed + 12;
        const alerted = pack.alertedUntil > elapsed;
        if (alerted && !wasAlerted) playWolfCall(false, centerX, centerZ);

        const nearbyDeer = deer.find(target => !target.defeated &&
            Math.hypot(target.x - centerX, target.z - centerZ) < 10);
        if (nearbyDeer && elapsed >= pack.lastDeerAlert) {
            frightenDeerGroup(nearbyDeer, centerX, centerZ);
            pack.lastDeerAlert = elapsed + 5;
        }

        if (gameStarted && !alerted && elapsed >= pack.nextHowl) {
            playWolfCall(true, centerX, centerZ);
            pack.nextHowl = elapsed + 24 + Math.random() * 24;
        }
        if (alerted && playerDistance < 8 && elapsed >= pack.nextGrowl) {
            playWolfCall(false, centerX, centerZ);
            pack.nextGrowl = elapsed + 5;
        }

        if (alerted) {
            const dx = centerX - player.x;
            const dz = centerZ - player.z;
            const length = Math.max(0.01, Math.hypot(dx, dz));
            pack.targetX = player.x + dx / length * 3.2;
            pack.targetZ = player.z + dz / length * 3.2;
            const closestWolf = Math.min(...members.map(member => Math.hypot(player.x - member.x, player.z - member.z)));
            if (closestWolf < 1.55 && elapsed >= pack.attackReadyAt) {
                survival.health = Math.max(0, survival.health - 7);
                pack.attackReadyAt = elapsed + 1.35;
                showToast('A wolf lunges from the pack!');
            }
        } else if (elapsed >= pack.nextDecision) {
            const angle = Math.random() * Math.PI * 2;
            const radius = 5 + Math.random() * 12;
            pack.targetX = THREE.MathUtils.clamp(pack.anchorX + Math.cos(angle) * radius, -190, 190);
            pack.targetZ = THREE.MathUtils.clamp(pack.anchorZ + Math.sin(angle) * radius, -190, 190);
            pack.nextDecision = elapsed + 7 + Math.random() * 7;
        }

        members.forEach((member, index) => {
            const angle = elapsed * 0.16 + index * Math.PI * 2 / members.length;
            const radius = alerted ? 1.5 + (index % 2) * 0.8 : 2 + (index % 2);
            member.targetX = pack.targetX + Math.cos(angle) * radius;
            member.targetZ = pack.targetZ + Math.sin(angle) * radius;
            member.nextDecision = elapsed + 1;
            updateSmallAnimal(member, delta, alerted ? 2.8 : 1.45, false);
        });
    }
}

function updateWorld(delta, isRaining) {
    for (const { tree, phase, target } of swayingTrees) {
        if (target.state === 'standing') {
            tree.rotation.z = Math.sin(elapsed * 0.55 + phase) * (isRaining ? 0.025 : 0.012);
        }
    }
    for (const pickup of pickups) {
        if (!pickup.collected && pickup.type === 'berries') pickup.group.rotation.y += delta * 0.08;
    }
    for (const group of deerGroups) {
        for (const animal of group.members) {
            if (animal.defeated) continue;
            if (animal.fleeing && elapsed >= animal.fleeUntil) animal.fleeing = false;
            if (!animal.fleeing && elapsed >= animal.nextDecision) {
                if (Math.random() < 0.24) {
                    animal.targetX = animal.x;
                    animal.targetZ = animal.z;
                } else {
                    const angle = Math.random() * Math.PI * 2;
                    const radius = 2 + Math.random() * 8;
                    animal.targetX = THREE.MathUtils.clamp(group.anchorX + Math.cos(angle) * radius, -190, 190);
                    animal.targetZ = THREE.MathUtils.clamp(group.anchorZ + Math.sin(angle) * radius, -190, 190);
                }
                animal.nextDecision = elapsed + 4 + Math.random() * 6;
            }
        }
    }
    for (const animal of deer) {
        if (animal.defeated) continue;

        const dx = animal.targetX - animal.x;
        const dz = animal.targetZ - animal.z;
        const distance = Math.hypot(dx, dz);
        const targetSpeed = distance > 0.55 ? (animal.fleeing ? 4.1 : 1.05) : 0;
        animal.speed = THREE.MathUtils.damp(animal.speed, targetSpeed, 2.2, delta);
        if (distance > 0.02) {
            const step = Math.min(distance, animal.speed * delta);
            const nextX = animal.x + dx / distance * step;
            const nextZ = animal.z + dz / distance * step;
            if (canAnimalMove(nextX, nextZ, 0.48)) {
                animal.x = nextX;
                animal.z = nextZ;
            } else {
                animal.targetX = animal.x;
                animal.targetZ = animal.z;
            }
            const targetHeading = Math.atan2(dx, dz);
            let headingDelta = THREE.MathUtils.euclideanModulo(targetHeading - animal.heading + Math.PI, Math.PI * 2) - Math.PI;
            animal.heading += headingDelta * (1 - Math.exp(-delta * 3.5));
        }

        animal.animal.position.set(animal.x, 0, animal.z);
        animal.animal.rotation.y = animal.heading;
        const gaitSpeed = 4 + animal.speed * 2.1;
        const stride = Math.min(1, animal.speed / 3.3);
        animal.legs.forEach(leg => {
            const phase = elapsed * gaitSpeed + leg.phase + animal.phase;
            leg.hip.rotation.x = Math.sin(phase) * (animal.fleeing ? 0.66 : 0.34) * stride;
            leg.knee.rotation.x = Math.max(0, Math.sin(phase + 0.55)) * (animal.fleeing ? 0.72 : 0.38) * stride;
        });
        animal.headPivot.rotation.x = Math.sin(elapsed * 1.4 + animal.phase) * 0.025 + (animal.fleeing ? -0.12 : 0);
    }

    updateWolfPacks(delta);
    for (const animal of foxes) updateSmallAnimal(animal, delta, 2.8, false);
    for (const animal of rabbits) updateSmallAnimal(animal, delta, 3.5, false);
    for (const bird of birds) {
        if (bird.node.userData.resourceTarget?.defeated) continue;
        bird.heading += delta * 0.16;
        bird.x += Math.cos(bird.heading) * delta * 2.1;
        bird.z += Math.sin(bird.heading) * delta * 2.1;
        bird.node.position.set(
            THREE.MathUtils.clamp(bird.x, -195, 195),
            bird.baseY + Math.sin(elapsed * 1.6 + bird.phase) * 0.35,
            THREE.MathUtils.clamp(bird.z, -195, 195)
        );
        bird.node.rotation.y = Math.atan2(Math.cos(bird.heading), Math.sin(bird.heading));
        bird.wings.forEach(wing => {
            wing.node.rotation.z = wing.side * (0.18 + Math.sin(elapsed * 15 + bird.phase) * 0.48);
        });
    }

    for (const target of resourceTargets) {
        if (target.kind === 'tree' && target.fallingTime !== null) {
            target.fallingTime += delta;
            const progress = Math.min(1, target.fallingTime / 0.95);
            const eased = 1 - Math.pow(1 - progress, 3);
            target.node.rotation.z = target.fallDirection * eased * Math.PI * 0.49;
            if (progress === 1) {
                target.node.visible = false;
                target.fallingTime = null;
                target.state = 'harvested';
                addTreeStump(target);
                inventory.wood += target.reward;
                showToast(`Tree felled — collected ${target.reward} wood`);
                updateHud();
            }
        } else if (target.kind === 'rock' && target.breakingTime !== null) {
            target.breakingTime += delta;
            const progress = Math.min(1, target.breakingTime / 0.32);
            target.node.scale.setScalar(1 - progress * 0.85);
            if (progress === 1) {
                target.node.visible = false;
                target.breakingTime = null;
                addRockFragments(target);
                inventory.stone += target.reward;
                inventory.flint += 2;
                showToast(`Rock mined — collected ${target.reward} stone and 2 flint`);
                updateHud();
            }
        }
    }

    if (campfire) {
        const flame = campfire.getObjectByName('flame');
        flame.scale.y = 0.88 + Math.sin(elapsed * 8) * 0.16;
        const innerFlame = campfire.getObjectByName('inner-flame');
        innerFlame.scale.y = 0.78 + Math.sin(elapsed * 10 + 1) * 0.14;
        campfireLight.intensity = 1.5 + Math.sin(elapsed * 12) * 0.35;
        if (Math.hypot(player.x - campfire.position.x, player.z - campfire.position.z) < 8 &&
            elapsed - lastFireSound >= 4) {
            lastFireSound = elapsed;
            playFireCrackle();
        }
    }
    for (const building of buildings) {
        if (!building.pivot) continue;
        const targetAngle = building.targetOpen ? -Math.PI * 0.48 : 0;
        building.pivot.rotation.y = THREE.MathUtils.damp(
            building.pivot.rotation.y,
            targetAngle,
            5,
            delta
        );
    }
    updateRain(delta, isRaining);
}

function getMapCell(x, z) {
    const column = Math.floor((x + MAP_WORLD_RADIUS) / MAP_CELL_SIZE);
    const row = Math.floor((z + MAP_WORLD_RADIUS) / MAP_CELL_SIZE);
    if (column < 0 || column >= MAP_GRID_SIZE || row < 0 || row >= MAP_GRID_SIZE) return -1;
    return row * MAP_GRID_SIZE + column;
}

function isMapPositionExplored(x, z) {
    const cell = getMapCell(x, z);
    return cell >= 0 && exploredMap[cell] === 1;
}

function updateMapExploration(force = false) {
    if (!force && elapsed - lastExploredAt < 0.25) return;
    lastExploredAt = elapsed;
    const cellRadius = Math.ceil(14 / MAP_CELL_SIZE);
    const centerColumn = Math.floor((player.x + MAP_WORLD_RADIUS) / MAP_CELL_SIZE);
    const centerRow = Math.floor((player.z + MAP_WORLD_RADIUS) / MAP_CELL_SIZE);
    let changed = false;
    for (let row = centerRow - cellRadius; row <= centerRow + cellRadius; row++) {
        for (let column = centerColumn - cellRadius; column <= centerColumn + cellRadius; column++) {
            if (row < 0 || row >= MAP_GRID_SIZE || column < 0 || column >= MAP_GRID_SIZE) continue;
            const x = -MAP_WORLD_RADIUS + (column + 0.5) * MAP_CELL_SIZE;
            const z = -MAP_WORLD_RADIUS + (row + 0.5) * MAP_CELL_SIZE;
            if (Math.hypot(x - player.x, z - player.z) > 14) continue;
            const index = row * MAP_GRID_SIZE + column;
            if (!exploredMap[index]) {
                exploredMap[index] = 1;
                changed = true;
            }
        }
    }
    if (changed && openMenu === 'map') drawWorldMap();
}

function drawWorldMap() {
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    const size = 900;
    mapCanvas.width = size * pixelRatio;
    mapCanvas.height = size * pixelRatio;
    mapContext.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    mapContext.clearRect(0, 0, size, size);
    mapContext.fillStyle = '#17251b';
    mapContext.fillRect(0, 0, size, size);

    const padding = 30;
    const mapSize = size - padding * 2;
    const cellSize = mapSize / MAP_GRID_SIZE;
    const mapPoint = (x, z) => ({
        x: padding + (x + MAP_WORLD_RADIUS) / (MAP_WORLD_RADIUS * 2) * mapSize,
        y: padding + (z + MAP_WORLD_RADIUS) / (MAP_WORLD_RADIUS * 2) * mapSize
    });

    for (let row = 0; row < MAP_GRID_SIZE; row++) {
        for (let column = 0; column < MAP_GRID_SIZE; column++) {
            const index = row * MAP_GRID_SIZE + column;
            if (!exploredMap[index]) continue;
            const variation = ((column * 17 + row * 29 + worldSeed) % 13) - 6;
            const green = 50 + variation;
            mapContext.fillStyle = `rgb(${43 + variation}, ${green}, ${39 + Math.floor(variation / 2)})`;
            mapContext.fillRect(
                padding + column * cellSize,
                padding + row * cellSize,
                cellSize + 0.5,
                cellSize + 0.5
            );
        }
    }

    const clearingPoint = mapPoint(0, 18);
    if (isMapPositionExplored(0, 18)) {
        mapContext.fillStyle = 'rgba(177, 165, 119, 0.2)';
        mapContext.fillRect(clearingPoint.x - mapSize * 8 / 420, clearingPoint.y - mapSize * 15 / 420,
            mapSize * 16 / 420, mapSize * 30 / 420);
        mapContext.fillStyle = '#d1c89d';
        mapContext.font = '12px system-ui, sans-serif';
        mapContext.fillText('Starting clearing', clearingPoint.x + 7, clearingPoint.y + 2);
    }

    if (isMapPositionExplored(25, 8)) {
        const pond = mapPoint(25, 8);
        mapContext.beginPath();
        mapContext.ellipse(pond.x, pond.y, mapSize * 8.5 / 420, mapSize * 8.5 / 420, 0, 0, Math.PI * 2);
        mapContext.fillStyle = '#897e60';
        mapContext.fill();
        mapContext.beginPath();
        mapContext.ellipse(pond.x, pond.y, mapSize * 7 / 420, mapSize * 7 / 420, 0, 0, Math.PI * 2);
        mapContext.fillStyle = '#467c83';
        mapContext.fill();
        mapContext.fillStyle = '#b5d4d0';
        mapContext.font = '12px system-ui, sans-serif';
        mapContext.fillText('Pond', pond.x + 11, pond.y - 9);
    }

    mapContext.fillStyle = '#193a25';
    for (const tree of resourceTargets.filter(target => target.kind === 'tree')) {
        if (!isMapPositionExplored(tree.x, tree.z)) continue;
        const point = mapPoint(tree.x, tree.z);
        mapContext.beginPath();
        mapContext.arc(point.x, point.y, tree.state === 'harvested' ? 1.7 : 2.5, 0, Math.PI * 2);
        mapContext.fillStyle = tree.state === 'harvested' ? '#71583e' : '#193a25';
        mapContext.fill();
    }
    mapContext.fillStyle = '#85877b';
    for (const feature of mapFeatures) {
        if (!isMapPositionExplored(feature.x, feature.z)) continue;
        const point = mapPoint(feature.x, feature.z);
        mapContext.fillRect(point.x - 1.4, point.y - 1.4, 2.8, 2.8);
    }

    for (const building of buildings) {
        if (!isMapPositionExplored(building.x, building.z)) continue;
        const point = mapPoint(building.x, building.z);
        mapContext.fillStyle = '#d4b37a';
        mapContext.fillRect(point.x - 3, point.y - 3, 6, 6);
    }
    if (campfire && isMapPositionExplored(campfire.position.x, campfire.position.z)) {
        const point = mapPoint(campfire.position.x, campfire.position.z);
        mapContext.beginPath();
        mapContext.arc(point.x, point.y, 4, 0, Math.PI * 2);
        mapContext.fillStyle = '#ee793e';
        mapContext.fill();
    }

    const playerPoint = mapPoint(player.x, player.z);
    mapContext.save();
    mapContext.translate(playerPoint.x, playerPoint.y);
    mapContext.rotate(-yaw);
    mapContext.beginPath();
    mapContext.moveTo(0, -11);
    mapContext.lineTo(7, 8);
    mapContext.lineTo(0, 5);
    mapContext.lineTo(-7, 8);
    mapContext.closePath();
    mapContext.fillStyle = '#f5f0cf';
    mapContext.strokeStyle = '#263126';
    mapContext.lineWidth = 2;
    mapContext.fill();
    mapContext.stroke();
    mapContext.restore();

    mapContext.strokeStyle = 'rgba(225, 230, 205, 0.4)';
    mapContext.lineWidth = 1;
    mapContext.strokeRect(padding, padding, mapSize, mapSize);
    mapContext.fillStyle = '#d3d5c6';
    mapContext.font = '11px system-ui, sans-serif';
    mapContext.textAlign = 'center';
    mapContext.fillText('N', size / 2, padding - 9);
    mapContext.fillText('S', size / 2, size - padding + 19);
    mapContext.textAlign = 'left';
    mapContext.fillText('W', padding - 18, size / 2 + 4);
    mapContext.textAlign = 'right';
    mapContext.fillText('E', size - padding + 18, size / 2 + 4);
    mapContext.textAlign = 'start';
}

function openWorldMap() {
    showGameMenu('map');
    drawWorldMap();
}

function showGameMenu(menu) {
    openMenu = menu;
    backpackMenu.hidden = menu !== 'backpack';
    taskMenu.hidden = menu !== 'tasks';
    worldMap.hidden = menu !== 'map';
    keys.clear();
    if (document.pointerLockElement) document.exitPointerLock();
}

function openBackpack(tab = 'inventory', atCampfire = false) {
    canCookAtCampfire = atCampfire;
    showGameMenu('backpack');
    if (atCampfire) {
        document.querySelectorAll('[data-crafting-category]').forEach(button => {
            const selected = button.dataset.craftingCategory === 'survival';
            button.classList.toggle('selected', selected);
            button.setAttribute('aria-selected', String(selected));
        });
        document.querySelectorAll('[data-crafting-content]').forEach(content => {
            content.hidden = content.dataset.craftingContent !== 'survival';
        });
    }
    document.querySelectorAll('[data-backpack-tab]').forEach(button => {
        const selected = button.dataset.backpackTab === tab;
        button.classList.toggle('selected', selected);
        button.setAttribute('aria-selected', String(selected));
    });
    document.querySelectorAll('[data-backpack-section]').forEach(section => {
        section.hidden = section.dataset.backpackSection !== tab;
    });
    updateHud();
}

function openTaskMenu() {
    canCookAtCampfire = false;
    showGameMenu('tasks');
}

function closeGameMenu() {
    if (!openMenu) return;
    openMenu = null;
    canCookAtCampfire = false;
    backpackMenu.hidden = true;
    taskMenu.hidden = true;
    worldMap.hidden = true;
    keys.clear();
    if (gameStarted) requestPointerLock();
}

function selectEquipmentSlot(index) {
    if (index === 2 && inventory.flashlight === 0) {
        showToast('Craft a flashlight first');
        return;
    }
    if (index === 3) {
        showToast('Slot 4 is empty');
        return;
    }
    selectedSlot = index;
    updateHud();
}

function requestPointerLock() {
    if (!renderer.domElement.requestPointerLock) return;
    const result = renderer.domElement.requestPointerLock();
    if (result && typeof result.catch === 'function') {
        result.catch(() => showToast('Click the game to capture the mouse'));
    }
}

function readSavedGame() {
    lastSaveError = '';
    let raw;
    try {
        raw = localStorage.getItem(SAVE_KEY);
    } catch {
        lastSaveError = 'Browser storage is unavailable; saved progress cannot be loaded.';
        return null;
    }
    if (!raw) return null;

    let save;
    try {
        save = JSON.parse(raw);
    } catch {
        lastSaveError = 'The saved progress could not be read.';
        return null;
    }
    const hasNumericValues = values => values && Object.values(values).every(Number.isFinite);
    const validBuildings = Array.isArray(save?.buildings) && save.buildings.every((building, index) =>
        building && buildingPieces.some(piece => piece.type === building.type) &&
        Number.isFinite(building.x) && Number.isFinite(building.y) &&
        Number.isFinite(building.z) && Number.isFinite(building.yaw) &&
        (!['wall', 'doorframe', 'door', 'window', 'roof', 'stairs'].includes(building.type) ||
            (Number.isInteger(building.foundationIndex) && building.foundationIndex >= 0 &&
                building.foundationIndex < index)));
    const validPickups = Array.isArray(save?.pickups) && save.pickups.every(pickup =>
        pickup &&
        ['wood', 'stone', 'flint', 'berries', 'meat'].includes(pickup.type) &&
        Number.isFinite(pickup.x) && Number.isFinite(pickup.z) &&
        Number.isFinite(pickup.amount));
    if (!save || save.version !== SAVE_VERSION ||
        !Number.isInteger(save.worldSeed) ||
        !Number.isFinite(save.elapsed) ||
        !save.player || !Number.isFinite(save.player.x) || !Number.isFinite(save.player.z) ||
        !Array.isArray(save.resources) ||
        !validBuildings || !validPickups ||
        !hasNumericValues(save.inventory) || !hasNumericValues(save.survival) ||
        save.resources.some(resource =>
            !resource || !['tree', 'rock'].includes(resource.kind) || !Number.isFinite(resource.health))) {
        lastSaveError = 'The saved progress is incomplete or from an unsupported version.';
        return null;
    }
    return save;
}

function saveMatchesWorld(save) {
    const resources = resourceTargets.filter(target => target.kind === 'tree' || target.kind === 'rock');
    const animalGroups = collectAnimalGroups();
    const matchingAnimals = Object.entries(animalGroups).every(([kind, states]) =>
        Array.isArray(save.animals?.[kind]) && save.animals[kind].length === states.length);
    const matchingResources = save.resources.length === resources.length &&
        save.resources.every((resource, index) => resource.kind === resources[index].kind);
    const matchingPickups = save.pickups.length >= basePickupCount &&
        pickups.slice(0, basePickupCount).every((pickup, index) => save.pickups[index]?.type === pickup.type);
    const matchingMap = Array.isArray(save.explored) && save.explored.length === exploredMap.length;
    if (!matchingAnimals || !matchingResources || !matchingPickups || !matchingMap) {
        lastSaveError = 'This saved progress does not match the generated forest.';
        return false;
    }
    return true;
}

function refreshContinueButton() {
    const save = readSavedGame();
    continueButton.hidden = !save || !saveMatchesWorld(save);
    if (lastSaveError) {
        document.querySelector('.menu-copy').textContent = lastSaveError;
    }
}

function collectAnimalGroups() {
    return { deer, wolves, foxes, rabbits, birds };
}

function createSaveData() {
    const animalGroups = {};
    for (const [kind, states] of Object.entries(collectAnimalGroups())) {
        animalGroups[kind] = states.map(state => {
            const node = kind === 'deer' ? state.animal : state.node;
            const target = node.userData.resourceTarget;
            return {
                x: state.x,
                z: state.z,
                targetX: state.targetX ?? state.x,
                targetZ: state.targetZ ?? state.z,
                heading: state.heading ?? 0,
                health: target.health,
                active: target.active,
                defeated: target.defeated,
                meatDropped: target.meatDropped
            };
        });
    }

    const harvestables = resourceTargets.filter(target => target.kind === 'tree' || target.kind === 'rock');
    return {
        version: SAVE_VERSION,
        worldSeed,
        elapsed,
        player: {
            x: player.x,
            z: player.z,
            eyeHeight: player.eyeHeight,
            verticalVelocity: player.verticalVelocity,
            grounded: player.grounded,
            yaw,
            pitch
        },
        survival: { ...survival },
        inventory: { ...inventory },
        buildingInventory: { ...buildingInventory },
        selectedSlot,
        flashlightOn,
        resources: harvestables.map(target => ({
            kind: target.kind,
            active: target.active,
            health: target.health,
            fallingTime: target.fallingTime ?? null,
            breakingTime: target.breakingTime ?? null,
            fallDirection: target.fallDirection ?? 1,
            state: target.state ?? null,
            visible: target.node.visible,
            rotationZ: target.node.rotation.z,
            stumpTimer: target.stumpTimer ?? null,
            stumpVisible: Boolean(target.stump),
            respawnAt: target.respawnAt ?? null
        })),
        pickups: pickups.map(target => ({
            type: target.type,
            subtype: target.subtype ?? null,
            amount: target.amount,
            x: target.x,
            z: target.z,
            active: target.active,
            collected: target.collected
        })),
        animals: animalGroups,
        buildings: buildings.map(building => ({
            type: building.type,
            x: building.x,
            y: building.y,
            z: building.z,
            yaw: building.yaw,
            foundationIndex: building.foundationIndex,
            slot: building.slot,
            targetOpen: building.targetOpen
        })),
        campfire: campfire ? { x: campfire.position.x, z: campfire.position.z } : null,
        explored: Array.from(exploredMap)
    };
}

function saveGame() {
    updateMapExploration(true);
    try {
        localStorage.setItem(SAVE_KEY, JSON.stringify(createSaveData()));
    } catch {
        lastSaveError = 'Could not save progress. Check that browser storage is available.';
        const errorMessage = document.querySelector('#save-error');
        errorMessage.textContent = lastSaveError;
        errorMessage.hidden = false;
        showToast(lastSaveError);
        return false;
    }
    lastSaveError = '';
    document.querySelector('#save-error').hidden = true;
    continueButton.hidden = false;
    return true;
}

function removePlacedBuildings() {
    for (const building of buildings) {
        scene.remove(building.node);
        disposeBuildingNode(building.node);
        for (const collider of building.colliders ?? []) {
            const index = colliders.indexOf(collider);
            if (index >= 0) colliders.splice(index, 1);
        }
        if (building.interactionTarget) {
            const index = interactiveMeshes.findIndex(mesh => mesh.userData.resourceTarget === building.interactionTarget);
            if (index >= 0) interactiveMeshes.splice(index, 1);
        }
    }
    buildings.length = 0;
    nextBuildingId = 0;
}

function removeDynamicPickups() {
    const removed = new Set(pickups.slice(basePickupCount));
    for (const pickup of removed) scene.remove(pickup.node);
    for (let index = pickups.length - 1; index >= basePickupCount; index--) pickups.splice(index, 1);
    for (let index = resourceTargets.length - 1; index >= 0; index--) {
        if (removed.has(resourceTargets[index])) resourceTargets.splice(index, 1);
    }
    for (let index = interactiveMeshes.length - 1; index >= 0; index--) {
        if (removed.has(interactiveMeshes[index].userData.resourceTarget)) interactiveMeshes.splice(index, 1);
    }
}

function removeCampfire() {
    if (!campfire) return;
    scene.remove(campfire);
    campfireTarget.active = false;
    const colliderIndex = colliders.indexOf(campfireCollider);
    if (colliderIndex >= 0) colliders.splice(colliderIndex, 1);
    for (let index = interactiveMeshes.length - 1; index >= 0; index--) {
        if (interactiveMeshes[index].userData.resourceTarget === campfireTarget) interactiveMeshes.splice(index, 1);
    }
    campfire = null;
    campfireLight = null;
    campfireTarget = null;
    campfireCollider = null;
}

function restoreSavedResources(savedResources) {
    const targets = resourceTargets.filter(target => target.kind === 'tree' || target.kind === 'rock');
    targets.forEach((target, index) => {
        const saved = savedResources[index];
        if (!saved || saved.kind !== target.kind) return;
        target.active = Boolean(saved.active);
        target.health = THREE.MathUtils.clamp(saved.health, 0, target.maxHealth);
        target.collider.active = target.active;
        target.fallingTime = saved.fallingTime;
        target.breakingTime = saved.breakingTime;
        target.fallDirection = saved.fallDirection;
        target.stumpTimer = saved.stumpTimer;
        target.respawnAt = saved.respawnAt;
        target.node.visible = Boolean(saved.visible);
        target.node.rotation.z = Number.isFinite(saved.rotationZ) ? saved.rotationZ : 0;
        if (target.kind === 'tree') {
            const damage = 1 - target.health / target.maxHealth;
            target.materials[0].color.copy(target.baseColors[0]).lerp(new THREE.Color(0x392c22), damage * 0.55);
            target.materials[1].color.copy(target.baseColors[1]).lerp(new THREE.Color(0x273b2c), damage * 0.25);
            target.state = saved.state ?? (target.active ? 'standing' : 'harvested');
            if (target.state === 'harvested' && saved.stumpVisible !== false && !target.stump) addTreeStump(target);
        } else {
            target.material.color.copy(target.baseColor).lerp(
                new THREE.Color(0x4b4d48),
                (1 - target.health / target.maxHealth) * 0.58
            );
            if (!target.active && target.breakingTime == null && !target.fragments) addRockFragments(target);
        }
    });
}

function restoreSavedPickups(savedPickups) {
    savedPickups.forEach((saved, index) => {
        let target = pickups[index];
        if (!target) {
            if (saved.type === 'berries') {
                createBerryBush(saved.x, saved.z);
                target = pickups[pickups.length - 1];
            } else {
                createPickup(saved.type, saved.x, saved.z, saved.subtype ?? undefined, saved.amount);
                target = pickups[pickups.length - 1];
            }
        }
        target.x = saved.x;
        target.z = saved.z;
        target.amount = saved.amount;
        target.subtype = saved.subtype ?? target.subtype;
        target.active = Boolean(saved.active);
        target.collected = Boolean(saved.collected);
        target.node.position.set(target.x, 0, target.z);
        target.node.visible = target.active;
        if (target.active) scene.add(target.node);
        else scene.remove(target.node);
    });
}

function restoreSavedAnimals(savedAnimals) {
    const groups = collectAnimalGroups();
    for (const [kind, states] of Object.entries(groups)) {
        states.forEach((state, index) => {
            const saved = savedAnimals?.[kind]?.[index];
            if (!saved) return;
            const node = kind === 'deer' ? state.animal : state.node;
            const target = node.userData.resourceTarget;
            state.x = saved.x;
            state.z = saved.z;
            state.targetX = saved.targetX;
            state.targetZ = saved.targetZ;
            state.heading = saved.heading;
            target.health = THREE.MathUtils.clamp(saved.health, 0, target.maxHealth);
            target.active = Boolean(saved.active);
            target.defeated = Boolean(saved.defeated);
            target.meatDropped = Boolean(saved.meatDropped);
            node.position.set(state.x, kind === 'birds' ? node.position.y : 0, state.z);
            node.visible = target.active && !target.defeated;
        });
    }
}

function restoreSavedBuildings(savedBuildings) {
    for (const saved of savedBuildings) {
        const placement = {
            x: saved.x,
            y: saved.y,
            z: saved.z,
            yaw: saved.yaw,
            slot: saved.slot,
            foundation: Number.isInteger(saved.foundationIndex) ? buildings[saved.foundationIndex] : null
        };
        const building = createPlacedBuilding(saved.type, placement);
        if (saved.targetOpen && building.collider) {
            building.targetOpen = true;
            building.collider.active = false;
            if (building.pivot) building.pivot.rotation.y = -Math.PI * 0.48;
        }
    }
}

function loadSavedGame(save = readSavedGame()) {
    if (!save || save.worldSeed !== worldSeed || !saveMatchesWorld(save)) return false;
    removePlacedBuildings();
    removeDynamicPickups();
    removeCampfire();
    restoreHarvestables();
    restoreSavedResources(save.resources);
    restoreSavedPickups(save.pickups);
    restoreSavedAnimals(save.animals);
    restoreSavedBuildings(save.buildings);
    if (save.campfire && Number.isFinite(save.campfire.x) && Number.isFinite(save.campfire.z)) {
        createCampfireAt(save.campfire.x, save.campfire.z);
    }

    Object.keys(inventory).forEach(name => {
        inventory[name] = Math.max(0, Number(save.inventory[name]) || 0);
    });
    for (const piece of buildingPieces) {
        buildingInventory[piece.type] = Math.max(0, Number(save.buildingInventory?.[piece.type]) || 0);
    }
    for (const stat of Object.keys(survival)) {
        survival[stat] = THREE.MathUtils.clamp(Number(save.survival[stat]) || 0, 0, 100);
    }
    player.x = THREE.MathUtils.clamp(save.player.x, -205, 205);
    player.z = THREE.MathUtils.clamp(save.player.z, -205, 205);
    player.eyeHeight = Number.isFinite(save.player.eyeHeight) ? save.player.eyeHeight : 1.7;
    player.verticalVelocity = Number.isFinite(save.player.verticalVelocity) ? save.player.verticalVelocity : 0;
    player.grounded = save.player.grounded !== false;
    yaw = Number.isFinite(save.player.yaw) ? save.player.yaw : 0;
    pitch = THREE.MathUtils.clamp(Number(save.player.pitch) || 0, -1.45, 1.45);
    elapsed = save.elapsed;
    selectedSlot = Number.isInteger(save.selectedSlot) ? THREE.MathUtils.clamp(save.selectedSlot, 0, 3) : 0;
    flashlightOn = Boolean(save.flashlightOn);
    exploredMap = new Uint8Array(MAP_GRID_SIZE * MAP_GRID_SIZE);
    if (Array.isArray(save.explored)) {
        save.explored.slice(0, exploredMap.length).forEach((value, index) => {
            exploredMap[index] = value ? 1 : 0;
        });
    }
    lastExploredAt = elapsed;
    camera.position.set(player.x, player.eyeHeight, player.z);
    camera.rotation.set(pitch, yaw, 0, 'YXZ');
    updateDayAndWeather();
    updateHud();
    return true;
}

function saveAndQuit() {
    if (saveGame()) returnToMenu();
}

function startGame(continueSaved = false) {
    if (gameStarted) return;
    gameStarted = true;
    if (!continueSaved) {
        elapsed = 0;
        lastExploredAt = 0;
    }
    mainMenu.hidden = true;
    worldMap.hidden = true;
    document.querySelector('.menu-copy').textContent =
        'Find your footing. Gather what you need. Make it through the night.';
    playButton.textContent = 'PLAY';
    pauseScreen.hidden = true;
    hud.hidden = false;
    showDayAnnouncement();
    startAmbience();
    requestPointerLock();
}

function returnToMenu() {
    gameStarted = false;
    cancelBuildingMode();
    openMenu = null;
    canCookAtCampfire = false;
    backpackMenu.hidden = true;
    taskMenu.hidden = true;
    worldMap.hidden = true;
    hideDayAnnouncement();
    keys.clear();
    lookedAtTarget = null;
    lookedAtDistance = Infinity;
    if (document.pointerLockElement) document.exitPointerLock();
    pauseScreen.hidden = true;
    hud.hidden = true;
    mainMenu.hidden = false;
    player.x = 0;
    player.z = 9;
    player.eyeHeight = 1.7;
    player.verticalVelocity = 0;
    player.grounded = true;
    survival.health = 100;
    survival.hunger = 100;
    survival.thirst = 100;
    survival.stamina = 100;
    selectedSlot = 0;
    buildRotation = 0;
    flashlightOn = false;
    for (const name of Object.keys(inventory)) inventory[name] = 0;
    for (const type of Object.keys(buildingInventory)) buildingInventory[type] = 0;
    removePlacedBuildings();
    removeDynamicPickups();
    restoreHarvestables();
    exploredMap.fill(0);
    for (const animal of deer) {
        animal.defeated = false;
        animal.active = true;
        animal.health = animal.maxHealth;
        animal.meatDropped = false;
        animal.animal.rotation.z = 0;
        animal.animal.visible = true;
        animal.fleeing = false;
        animal.speed = 0;
    }
    wolfPacks.forEach(pack => {
        pack.alertedUntil = 0;
        pack.attackReadyAt = 0;
        pack.nextHowl = elapsed + 18 + Math.random() * 18;
        pack.targetX = pack.anchorX;
        pack.targetZ = pack.anchorZ;
    });
    for (const group of [wolves, foxes, rabbits, birds]) {
        for (const animal of group) {
            const target = animal.node.userData.resourceTarget;
            target.active = true;
            target.defeated = false;
            target.meatDropped = false;
            target.health = target.maxHealth;
            animal.node.visible = true;
            animal.fleeing = false;
            animal.nextDecision = elapsed + 1 + Math.random() * 3;
        }
    }
    removeCampfire();
    camera.position.set(player.x, player.eyeHeight, player.z);
    updateHud();
}

function animate() {
    requestAnimationFrame(animate);
    const delta = Math.min(clock.getDelta(), 0.05);
    elapsed += delta;
    const weatherPhase = elapsed % 240;
    const isRaining = weatherPhase > 145 && weatherPhase < 205;

    if (gameStarted) {
        const sprinting = movePlayer(delta);
        updateSurvival(delta, sprinting);
        updateInteractionHint();
        updateBuildPreview();
        updateMapExploration();
    }
    compassRose.style.transform = `rotate(${yaw}rad)`;

    updateDayAndWeather();
    updateWorld(delta, isRaining);
    updateToolSwing(delta);
    renderer.render(scene, camera);
}

playButton.addEventListener('click', startGame);
continueButton.addEventListener('click', () => {
    const save = readSavedGame();
    if (!save || !loadSavedGame(save)) {
        refreshContinueButton();
        document.querySelector('.menu-copy').textContent =
            lastSaveError || 'Saved progress could not be loaded.';
        return;
    }
    startGame(true);
});
document.querySelector('#resume-button').addEventListener('click', () => {
    pauseScreen.hidden = true;
    requestPointerLock();
});
document.querySelector('#save-quit-button').addEventListener('click', saveAndQuit);
document.querySelector('#return-menu-button').addEventListener('click', returnToMenu);
document.querySelector('#eat-button').addEventListener('click', eatBerries);
document.querySelector('#eat-meat-button').addEventListener('click', eatMeat);
document.querySelector('#drink-button').addEventListener('click', drinkWater);
document.querySelector('#craft-button').addEventListener('click', craftCampfire);
document.querySelector('#craft-flashlight-button').addEventListener('click', craftFlashlight);
document.querySelector('#cook-meat-button').addEventListener('click', cookMeat);
document.querySelectorAll('[data-close-menu]').forEach(button => {
    button.addEventListener('click', closeGameMenu);
});
document.querySelectorAll('[data-backpack-tab]').forEach(button => {
    button.addEventListener('click', () => {
        const tab = button.dataset.backpackTab;
        document.querySelectorAll('[data-backpack-tab]').forEach(tabButton => {
            const selected = tabButton === button;
            tabButton.classList.toggle('selected', selected);
            tabButton.setAttribute('aria-selected', String(selected));
        });
        document.querySelectorAll('[data-backpack-section]').forEach(section => {
            section.hidden = section.dataset.backpackSection !== tab;
        });
    });
});
document.querySelectorAll('[data-crafting-category]').forEach(button => {
    button.addEventListener('click', () => {
        const category = button.dataset.craftingCategory;
        document.querySelectorAll('[data-crafting-category]').forEach(categoryButton => {
            const selected = categoryButton === button;
            categoryButton.classList.toggle('selected', selected);
            categoryButton.setAttribute('aria-selected', String(selected));
        });
        document.querySelectorAll('[data-crafting-content]').forEach(content => {
            content.hidden = content.dataset.craftingContent !== category;
        });
    });
});
document.querySelectorAll('.equipment-option').forEach(option => {
    option.addEventListener('click', () => {
        selectEquipmentSlot(Number(option.dataset.equipmentSlot));
    });
});

document.querySelector('#settings-button').addEventListener('click', () => {
    settingsPanel.hidden = false;
});
document.querySelector('#instructions-button').addEventListener('click', () => {
    instructionsPanel.hidden = false;
});
document.querySelectorAll('.close-dialog').forEach(button => {
    button.addEventListener('click', () => {
        settingsPanel.hidden = true;
        instructionsPanel.hidden = true;
    });
});

sensitivityInput.addEventListener('input', () => {
    settings.sensitivity = Number(sensitivityInput.value);
});
soundToggle.addEventListener('change', () => {
    settings.soundEnabled = soundToggle.checked;
    if (settings.soundEnabled && gameStarted) startAmbience();
    if (ambienceGain && audioContext) {
        ambienceGain.gain.setTargetAtTime(settings.soundEnabled ? 0.12 : 0, audioContext.currentTime, 0.15);
        rainGain.gain.setTargetAtTime(0, audioContext.currentTime, 0.15);
    }
});

document.addEventListener('keydown', event => {
    if (
        event.code === 'Space' &&
        !gameStarted &&
        !mainMenu.hidden &&
        settingsPanel.hidden &&
        instructionsPanel.hidden
    ) {
        if (!(event.target instanceof Element) || !event.target.closest('button')) {
            event.preventDefault();
            startGame();
        }
    }

    if (event.code === 'Escape' && openMenu) {
        closeGameMenu();
        return;
    }

    if (event.code === 'Escape' && buildMode) {
        cancelBuildingMode();
        return;
    }

    if (event.code === 'Escape') {
        settingsPanel.hidden = true;
        instructionsPanel.hidden = true;
    }

    if (!gameStarted || settingsPanel.hidden === false || instructionsPanel.hidden === false) return;
    if (event.code === 'KeyM' && !event.repeat) {
        if (openMenu === 'map') closeGameMenu();
        else openWorldMap();
        return;
    }
    if (openMenu) return;
    if (buildMode) {
        if (event.code === 'KeyB' && !event.repeat) cancelBuildingMode();
        if (event.code === 'KeyR' && !event.repeat) {
            buildRotation = (buildRotation + Math.PI / 2) % (Math.PI * 2);
            updateBuildPreview();
        }
        const piece = buildingPieces.find(candidate => candidate.hotkey === event.key);
        if (piece && !event.repeat) selectBuildPiece(piece.type);
        return;
    }
    if (event.code === 'KeyB' && !event.repeat) {
        beginBuildingMode();
        return;
    }
    if (event.code === 'KeyI' && !event.repeat) {
        if (openMenu === 'backpack') closeGameMenu();
        else openBackpack();
        return;
    }
    if (event.code === 'KeyJ' && !event.repeat) {
        if (openMenu === 'tasks') closeGameMenu();
        else openTaskMenu();
        return;
    }
    if (event.code === 'Space') event.preventDefault();
    keys.add(event.code);
    if (event.code === 'KeyE' && !event.repeat) collectNearby();
    if (/^Digit[1-4]$/.test(event.code) && !event.repeat) {
        const slot = Number(event.code.slice(-1)) - 1;
        selectEquipmentSlot(slot);
    }
    if (event.code === 'KeyF' && !event.repeat && selectedSlot === 2 && inventory.flashlight > 0) {
        flashlightOn = !flashlightOn;
        showToast(`Flashlight ${flashlightOn ? 'on' : 'off'}`);
    }
});

document.addEventListener('keyup', event => keys.delete(event.code));
window.addEventListener('blur', () => keys.clear());

renderer.domElement.addEventListener('mousedown', event => {
    if (!buildMode) return;
    if (event.button === 0) {
        event.preventDefault();
        placeBuildingPiece();
    } else if (event.button === 2) {
        event.preventDefault();
        cancelBuildingMode();
    }
});
renderer.domElement.addEventListener('contextmenu', event => event.preventDefault());
document.addEventListener('contextmenu', event => {
    if (buildMode) event.preventDefault();
});

document.addEventListener('mousemove', event => {
    if (document.pointerLockElement !== renderer.domElement) return;
    yaw -= event.movementX * 0.002 * settings.sensitivity;
    pitch -= event.movementY * 0.002 * settings.sensitivity;
    pitch = THREE.MathUtils.clamp(pitch, -1.45, 1.45);
});

document.addEventListener('pointerlockchange', () => {
    const locked = document.pointerLockElement === renderer.domElement;
    if (gameStarted && !locked && !openMenu && !buildMode) {
        keys.clear();
        pauseScreen.hidden = false;
    } else if (locked) {
        pauseScreen.hidden = true;
    }
});

renderer.domElement.addEventListener('click', () => {
    if (!buildMode && gameStarted && document.pointerLockElement !== renderer.domElement) requestPointerLock();
});

window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.6));
    if (openMenu === 'map') drawWorldMap();
});

setupOutfit();
renderBuildingOptions();
document.querySelectorAll('.hotbar-slot').forEach(slot => {
    slot.addEventListener('click', () => {
        const index = Number(slot.dataset.slot);
        if (index === 2 && inventory.flashlight === 0) {
            showToast('Craft a flashlight first');
            return;
        }
        if (index > 2) return;
        selectedSlot = index;
        updateHud();
    });
});
const startupSave = readSavedGame();
worldSeed = startupSave?.worldSeed ?? Math.floor(Math.random() * WORLD_SEED_MAX) + 1;
generateWorld(worldSeed);
createHeldTools();
updateHud();
refreshContinueButton();
animate();
