import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';

const gameRoot = document.querySelector('#game');
const mainMenu = document.querySelector('#main-menu');
const pauseScreen = document.querySelector('#pause-screen');
const hud = document.querySelector('#game-hud');
const settingsPanel = document.querySelector('#settings-panel');
const instructionsPanel = document.querySelector('#instructions-panel');
const playButton = document.querySelector('#play-button');
const sensitivityInput = document.querySelector('#sensitivity');
const soundToggle = document.querySelector('#sound-toggle');
const toast = document.querySelector('#toast');

const scene = new THREE.Scene();
const dayColor = new THREE.Color(0x9ab8bd);
const nightColor = new THREE.Color(0x18263a);
scene.background = dayColor.clone();
scene.fog = new THREE.Fog(dayColor.clone(), 28, 145);

const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.1, 260);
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
const keys = new Set();
const pickups = [];
const colliders = [];
const swayingTrees = [];
const deer = [];
const inventory = { wood: 0, stone: 0, berries: 0, water: 0 };
const survival = { health: 100, hunger: 100, thirst: 100, stamina: 100 };
const player = { x: 0, z: 9, eyeHeight: 1.7, verticalVelocity: 0, grounded: true };
const settings = { sensitivity: 1, soundEnabled: true };
let yaw = 0;
let pitch = 0;
let elapsed = 0;
let gameStarted = false;
let toastTimeout;
let lastHintUpdate = 0;
let audioContext;
let ambienceGain;
let rainGain;
let windSource;
let campfire;
let campfireLight;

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
    cabin: new THREE.MeshStandardMaterial({ color: 0x69472d, roughness: 0.91 }),
    roof: new THREE.MeshStandardMaterial({ color: 0x34362f, roughness: 0.95 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x9cbdad, roughness: 0.4 }),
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

const ground = new THREE.Mesh(new THREE.PlaneGeometry(260, 260), materials.ground);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

const path = new THREE.Mesh(
    new THREE.PlaneGeometry(5, 75),
    new THREE.MeshStandardMaterial({ color: 0x73684e, roughness: 1 })
);
path.rotation.x = -Math.PI / 2;
path.position.set(0, 0.012, 16);
scene.add(path);

function createTree(x, z, scale = 1) {
    const tree = new THREE.Group();
    tree.position.set(x, 0, z);
    tree.scale.setScalar(scale);

    const trunkHeight = 4.3 + Math.random() * 1.5;
    const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.48, trunkHeight, 7),
        materials.bark
    );
    trunk.position.y = trunkHeight / 2;
    trunk.castShadow = true;
    tree.add(trunk);

    const foliageMaterial = materials.leaves[Math.floor(Math.random() * materials.leaves.length)];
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
    }

    scene.add(tree);
    colliders.push({ x, z, radius: 0.9 * scale });
    swayingTrees.push({ tree, phase: Math.random() * Math.PI * 2 });
}

function createBush(x, z, scale = 1) {
    const bush = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.9, 1),
        materials.leaves[Math.floor(Math.random() * materials.leaves.length)]
    );
    bush.position.set(x, 0.65 * scale, z);
    bush.scale.set(scale * 1.25, scale * 0.8, scale);
    bush.castShadow = true;
    scene.add(bush);
}

function createRock(x, z, scale = 1) {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.65, 0), materials.rock);
    rock.position.set(x, 0.38 * scale, z);
    rock.scale.set(scale * (0.9 + Math.random() * 0.5), scale * (0.7 + Math.random() * 0.5), scale);
    rock.rotation.set(Math.random(), Math.random() * Math.PI, Math.random());
    rock.castShadow = true;
    rock.receiveShadow = true;
    scene.add(rock);
}

function createCabin() {
    const cabin = new THREE.Group();
    const wall = new THREE.Mesh(new THREE.BoxGeometry(8, 4.4, 6), materials.cabin);
    wall.position.y = 2.2;
    wall.castShadow = true;
    wall.receiveShadow = true;
    cabin.add(wall);

    const logMaterial = materials.barkLight;
    for (let i = 0; i < 9; i++) {
        const log = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 8.3, 8), logMaterial);
        log.rotation.z = Math.PI / 2;
        log.position.set(0, 0.35 + i * 0.48, 3.03);
        log.castShadow = true;
        cabin.add(log);
        const sideLog = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 6.2, 8), logMaterial);
        sideLog.rotation.x = Math.PI / 2;
        sideLog.position.set(4.03, 0.35 + i * 0.48, 0);
        sideLog.castShadow = true;
        cabin.add(sideLog);
        const otherSideLog = sideLog.clone();
        otherSideLog.position.x = -4.03;
        cabin.add(otherSideLog);
    }

    const door = new THREE.Mesh(
        new THREE.BoxGeometry(1.45, 2.9, 0.15),
        new THREE.MeshStandardMaterial({ color: 0x3c3023, roughness: 0.95 })
    );
    door.position.set(0, 1.45, 3.1);
    cabin.add(door);

    const roof = new THREE.Mesh(new THREE.ConeGeometry(6.7, 3.7, 4), materials.roof);
    roof.position.y = 6.1;
    roof.rotation.y = Math.PI / 4;
    roof.castShadow = true;
    cabin.add(roof);

    for (const x of [-2.35, 2.35]) {
        const window = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.9, 0.12), materials.glass);
        window.position.set(x, 2.7, 3.08);
        cabin.add(window);
        const crossbar = new THREE.Mesh(
            new THREE.BoxGeometry(1.18, 0.1, 0.16),
            new THREE.MeshStandardMaterial({ color: 0x493522 })
        );
        crossbar.position.copy(window.position);
        cabin.add(crossbar);
    }

    cabin.position.set(0, 0, -18);
    scene.add(cabin);
    colliders.push({ x: 0, z: -18, radius: 4.7 });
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
    const grass = new THREE.InstancedMesh(bladeGeometry, grassMaterial, 1900);
    grass.receiveShadow = true;
    const dummy = new THREE.Object3D();

    for (let i = 0; i < 1900; i++) {
        const x = (Math.random() - 0.5) * 190;
        const z = (Math.random() - 0.5) * 190;
        if ((Math.abs(x) < 5 && z > 8 && z < 40) || (Math.abs(x) < 12 && z < -10 && z > -26)) {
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
    createCabin();
    createPond();

    for (let i = 0; i < 125; i++) {
        let x;
        let z;
        do {
            x = (Math.random() - 0.5) * 150;
            z = (Math.random() - 0.5) * 150;
        } while (
            (Math.abs(x) < 12 && z > -29 && z < -7) ||
            (Math.abs(x) < 8 && z > 3 && z < 34) ||
            (x > 14 && x < 36 && z > -4 && z < 20)
        );
        createTree(x, z, 0.75 + Math.random() * 0.8);
    }

    for (let i = 0; i < 52; i++) {
        createBush((Math.random() - 0.5) * 120, (Math.random() - 0.5) * 120, 0.65 + Math.random() * 0.75);
    }

    for (let i = 0; i < 48; i++) {
        createRock((Math.random() - 0.5) * 110, (Math.random() - 0.5) * 110, 0.5 + Math.random() * 0.8);
    }
}

function createPickup(type, x, z) {
    const group = new THREE.Group();
    let mesh;
    let amount = 1;

    if (type === 'wood') {
        mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 1.1, 7), materials.woodPickup);
        mesh.rotation.z = Math.PI / 2;
        mesh.position.y = 0.22;
        amount = 2;
    } else if (type === 'stone') {
        mesh = new THREE.Mesh(new THREE.DodecahedronGeometry(0.34, 0), materials.rock);
        mesh.position.y = 0.28;
    } else {
        const stem = new THREE.Mesh(
            new THREE.ConeGeometry(0.24, 0.55, 5),
            new THREE.MeshStandardMaterial({ color: 0x557043, roughness: 1 })
        );
        stem.position.y = 0.28;
        group.add(stem);
        for (let i = 0; i < 3; i++) {
            const berry = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), materials.berry);
            berry.position.set((Math.random() - 0.5) * 0.36, 0.39 + Math.random() * 0.2, (Math.random() - 0.5) * 0.36);
            group.add(berry);
        }
        mesh = null;
        amount = 2;
    }

    if (mesh) {
        mesh.castShadow = true;
        group.add(mesh);
    }
    group.position.set(x, 0.05, z);
    scene.add(group);
    pickups.push({ type, amount, x, z, group, collected: false, phase: Math.random() * Math.PI * 2 });
}

function createPickups() {
    const types = ['wood', 'stone', 'berries'];
    const counts = { wood: 27, stone: 24, berries: 20 };

    for (const type of types) {
        for (let i = 0; i < counts[type]; i++) {
            const angle = Math.random() * Math.PI * 2;
            const radius = 10 + Math.random() * 70;
            createPickup(type, Math.cos(angle) * radius, Math.sin(angle) * radius);
        }
    }
}

function createDeer(x, z) {
    const animal = new THREE.Group();
    const coat = new THREE.MeshStandardMaterial({ color: 0x806044, roughness: 0.95 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x423629, roughness: 1 });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.48, 0.9, 4, 8), coat);
    body.rotation.z = Math.PI / 2;
    body.position.y = 1.1;
    animal.add(body);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 0.9, 7), coat);
    neck.position.set(0, 1.5, 0.68);
    neck.rotation.x = -0.3;
    animal.add(neck);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 7), coat);
    head.position.set(0, 1.82, 1.02);
    animal.add(head);

    const legs = [];
    for (const x of [-0.28, 0.28]) {
        for (const zOffset of [-0.42, 0.43]) {
            const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.055, 0.82, 6), dark);
            leg.position.set(x, 0.48, zOffset);
            animal.add(leg);
            legs.push(leg);
        }
    }

    for (const side of [-1, 1]) {
        const ear = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.4, 5), coat);
        ear.position.set(side * 0.16, 2.05, 0.93);
        ear.rotation.z = side * 0.45;
        animal.add(ear);
    }

    animal.position.set(x, 0, z);
    scene.add(animal);
    deer.push({ animal, x, z, phase: Math.random() * Math.PI * 2, legs });
}

function populateWildlife() {
    createDeer(-35, -22);
    createDeer(42, -34);
    createDeer(-45, 36);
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
    const dayLength = 220;
    const phase = (elapsed % dayLength) / dayLength;
    const angle = phase * Math.PI * 2 - Math.PI / 2;
    const sunHeight = Math.sin(angle);
    const daylight = THREE.MathUtils.smoothstep(sunHeight, -0.16, 0.3);
    sunlight.position.set(Math.cos(angle) * 80, Math.max(5, sunHeight * 95), 25);
    sunlight.intensity = 0.08 + daylight * 2.3;
    sunlight.color.setRGB(1, 0.79 + daylight * 0.14, 0.62 + daylight * 0.32);
    hemisphereLight.intensity = 0.24 + daylight * 1.05;
    scene.background.copy(nightColor).lerp(dayColor, 0.32 + daylight * 0.68);
    scene.fog.color.copy(scene.background);
    scene.fog.near = 26;
    scene.fog.far = 100 + daylight * 55;
    renderer.toneMappingExposure = 0.78 + daylight * 0.34;

    const weatherPhase = elapsed % 180;
    const isRaining = weatherPhase > 125 && weatherPhase < 165;
    updateAudio(isRaining);

    const day = Math.floor(elapsed / dayLength) + 1;
    const timeLabel = daylight > 0.38 ? 'DAYLIGHT' : (sunHeight > -0.3 ? 'DUSK' : 'NIGHT');
    document.querySelector('#world-status').textContent =
        `DAY ${day} · ${timeLabel} · ${isRaining ? 'RAIN' : 'CLEAR'}`;
    return isRaining;
}

function findNearbyPickup() {
    let nearest = null;
    let nearestDistance = Infinity;
    for (const pickup of pickups) {
        if (pickup.collected) continue;
        const distance = Math.hypot(pickup.x - player.x, pickup.z - player.z);
        if (distance < nearestDistance) {
            nearest = pickup;
            nearestDistance = distance;
        }
    }
    return { pickup: nearest, distance: nearestDistance };
}

function updateInteractionHint() {
    if (elapsed - lastHintUpdate < 0.12) return;
    lastHintUpdate = elapsed;
    const { pickup, distance } = findNearbyPickup();
    const pondDistance = Math.hypot(player.x - 25, player.z - 8);
    const hint = document.querySelector('#interaction-hint');

    if (pondDistance < 8) {
        hint.textContent = 'Press E to fill your water supply at the stream.';
    } else if (pickup && distance < 3.4) {
        const name = pickup.type === 'berries' ? 'berries' : pickup.type;
        hint.textContent = `Press E to gather ${name}.`;
    } else {
        hint.textContent = 'Explore the forest and gather supplies.';
    }
}

function collectNearby() {
    const pondDistance = Math.hypot(player.x - 25, player.z - 8);
    if (pondDistance < 8 && inventory.water < 6) {
        inventory.water = Math.min(6, inventory.water + 1);
        showToast('Collected fresh water');
        playTone(680);
        updateHud();
        return;
    }

    const { pickup, distance } = findNearbyPickup();
    if (!pickup || distance > 3.4) {
        showToast('Nothing nearby to gather');
        return;
    }

    pickup.collected = true;
    scene.remove(pickup.group);
    inventory[pickup.type] += pickup.amount;
    const label = pickup.type === 'berries' ? 'berries' : pickup.type;
    showToast(`Collected ${pickup.amount} ${label}`);
    playTone(pickup.type === 'stone' ? 350 : 540);
    updateHud();
}

function updateHud() {
    for (const name of ['health', 'hunger', 'thirst', 'stamina']) {
        const meter = document.querySelector(`#${name}-meter`);
        meter.style.width = `${THREE.MathUtils.clamp(survival[name], 0, 100)}%`;
        meter.setAttribute('aria-valuenow', String(Math.round(survival[name])));
    }
    for (const name of ['wood', 'stone', 'berries', 'water']) {
        document.querySelector(`#${name === 'berries' ? 'berry' : name}-count`).textContent = String(inventory[name]);
    }
    document.querySelector('#eat-button').disabled = inventory.berries === 0 || survival.hunger >= 100;
    document.querySelector('#drink-button').disabled = inventory.water === 0 || survival.thirst >= 100;
    document.querySelector('#craft-button').disabled = inventory.wood < 4 || inventory.stone < 3;
}

function eatBerries() {
    if (inventory.berries < 1 || survival.hunger >= 100) return;
    inventory.berries--;
    survival.hunger = Math.min(100, survival.hunger + 28);
    showToast('You ate a handful of berries');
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
    if (inventory.wood < 4 || inventory.stone < 3) {
        showToast('You need 4 wood and 3 stones');
        return;
    }
    if (campfire) {
        showToast('You already have a campfire');
        return;
    }

    inventory.wood -= 4;
    inventory.stone -= 3;
    const forwardX = -Math.sin(yaw);
    const forwardZ = -Math.cos(yaw);
    const x = player.x + forwardX * 2.8;
    const z = player.z + forwardZ * 2.8;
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

    const ember = new THREE.PointLight(0xff8133, 1.8, 13);
    ember.position.y = 1.15;
    campfire.add(ember);
    campfire.position.set(x, 0, z);
    scene.add(campfire);
    campfireLight = ember;
    showToast('Campfire crafted — keep warm nearby');
    playTone(430);
    updateHud();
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
    const forward = Number(keys.has('KeyW')) - Number(keys.has('KeyS'));
    const strafe = Number(keys.has('KeyD')) - Number(keys.has('KeyA'));
    const movement = new THREE.Vector2(strafe, forward);
    if (movement.lengthSq() > 1) movement.normalize();

    const wantsSprint = keys.has('ShiftLeft') || keys.has('ShiftRight');
    const sprinting = wantsSprint && forward > 0 && survival.stamina > 0;
    const speed = sprinting ? 8.2 : 4.8;
    const directionX = Math.cos(yaw) * movement.x - Math.sin(yaw) * movement.y;
    const directionZ = -Math.sin(yaw) * movement.x - Math.cos(yaw) * movement.y;
    const nextX = THREE.MathUtils.clamp(player.x + directionX * speed * delta, -122, 122);
    const nextZ = THREE.MathUtils.clamp(player.z + directionZ * speed * delta, -122, 122);

    const blocked = colliders.some(collider =>
        Math.hypot(nextX - collider.x, nextZ - collider.z) < collider.radius
    );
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

function updateWorld(delta, isRaining) {
    for (const { tree, phase } of swayingTrees) {
        tree.rotation.z = Math.sin(elapsed * 0.55 + phase) * (isRaining ? 0.025 : 0.012);
    }
    for (const pickup of pickups) {
        if (!pickup.collected) {
            pickup.group.position.y = 0.05 + Math.sin(elapsed * 1.7 + pickup.phase) * 0.08;
            pickup.group.rotation.y += delta * 0.35;
        }
    }
    for (const animal of deer) {
        const phase = elapsed * 0.18 + animal.phase;
        animal.animal.position.x = animal.x + Math.sin(phase) * 2.4;
        animal.animal.position.z = animal.z + Math.cos(phase * 0.72) * 1.7;
        animal.animal.rotation.y = Math.atan2(Math.cos(phase) * 0.4, -Math.cos(phase * 0.72));
        animal.legs.forEach((leg, index) => {
            leg.rotation.x = Math.sin(elapsed * 4 + animal.phase + index * Math.PI) * 0.09;
        });
    }
    if (campfire) {
        const flame = campfire.getObjectByName('flame');
        flame.scale.y = 0.88 + Math.sin(elapsed * 8) * 0.16;
        campfireLight.intensity = 1.5 + Math.sin(elapsed * 12) * 0.35;
    }
    updateRain(delta, isRaining);
}

function requestPointerLock() {
    if (!renderer.domElement.requestPointerLock) return;
    const result = renderer.domElement.requestPointerLock();
    if (result && typeof result.catch === 'function') {
        result.catch(() => showToast('Click the game to capture the mouse'));
    }
}

function startGame() {
    if (gameStarted) return;
    gameStarted = true;
    mainMenu.hidden = true;
    document.querySelector('.menu-copy').textContent =
        'Find your footing. Gather what you need. Make it through the night.';
    playButton.textContent = 'PLAY';
    pauseScreen.hidden = true;
    hud.hidden = false;
    startAmbience();
    requestPointerLock();
}

function returnToMenu() {
    gameStarted = false;
    keys.clear();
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
    for (const name of Object.keys(inventory)) inventory[name] = 0;
    pickups.forEach(pickup => {
        if (pickup.collected) {
            pickup.collected = false;
            scene.add(pickup.group);
        }
    });
    if (campfire) {
        scene.remove(campfire);
        campfire = null;
        campfireLight = null;
    }
    camera.position.set(player.x, player.eyeHeight, player.z);
    updateHud();
}

function animate() {
    requestAnimationFrame(animate);
    const delta = Math.min(clock.getDelta(), 0.05);
    elapsed += delta;
    const weatherPhase = elapsed % 180;
    const isRaining = weatherPhase > 125 && weatherPhase < 165;

    if (gameStarted) {
        const sprinting = movePlayer(delta);
        updateSurvival(delta, sprinting);
        updateInteractionHint();
    }

    updateDayAndWeather();
    updateWorld(delta, isRaining);
    renderer.render(scene, camera);
}

playButton.addEventListener('click', startGame);
document.querySelector('#resume-button').addEventListener('click', () => {
    pauseScreen.hidden = true;
    requestPointerLock();
});
document.querySelector('#return-menu-button').addEventListener('click', returnToMenu);
document.querySelector('#eat-button').addEventListener('click', eatBerries);
document.querySelector('#drink-button').addEventListener('click', drinkWater);
document.querySelector('#craft-button').addEventListener('click', craftCampfire);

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

    if (event.code === 'Escape') {
        settingsPanel.hidden = true;
        instructionsPanel.hidden = true;
    }

    if (!gameStarted || settingsPanel.hidden === false || instructionsPanel.hidden === false) return;
    if (event.code === 'Space') event.preventDefault();
    keys.add(event.code);
    if (event.code === 'KeyE' && !event.repeat) collectNearby();
});

document.addEventListener('keyup', event => keys.delete(event.code));
window.addEventListener('blur', () => keys.clear());

document.addEventListener('mousemove', event => {
    if (document.pointerLockElement !== renderer.domElement) return;
    yaw -= event.movementX * 0.002 * settings.sensitivity;
    pitch -= event.movementY * 0.002 * settings.sensitivity;
    pitch = THREE.MathUtils.clamp(pitch, -1.45, 1.45);
});

document.addEventListener('pointerlockchange', () => {
    const locked = document.pointerLockElement === renderer.domElement;
    if (gameStarted && !locked) {
        keys.clear();
        pauseScreen.hidden = false;
    } else if (locked) {
        pauseScreen.hidden = true;
    }
});

renderer.domElement.addEventListener('click', () => {
    if (gameStarted && document.pointerLockElement !== renderer.domElement) requestPointerLock();
});

window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.6));
});

setupOutfit();
createWorld();
createPickups();
populateWildlife();
updateHud();
animate();
