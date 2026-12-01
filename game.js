
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87a9b5);
scene.fog = new THREE.Fog(0x87a9b5, 20, 100);

const camera = new THREE.PerspectiveCamera(
    75,
    window.innerWidth / window.innerHeight,
    0.1,
    1000
);

camera.position.set(0, 2, 8);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
document.body.appendChild(renderer.domElement);

const startScreen = document.querySelector('#start-screen');
const startButton = document.querySelector('#start-button');
const spritePreview = document.querySelector('.sprite-preview');
const colorOptions = document.querySelectorAll('.color-option');
let gameStarted = false;

colorOptions.forEach(option => {
    option.style.setProperty('--swatch-color', option.dataset.color);
    option.addEventListener('click', () => {
        spritePreview.style.setProperty('--sprite-color', option.dataset.color);
        colorOptions.forEach(colorOption => {
            const selected = colorOption === option;
            colorOption.classList.toggle('selected', selected);
            colorOption.setAttribute('aria-pressed', String(selected));
        });
    });
});

function startGame() {
    if (gameStarted) return;

    gameStarted = true;
    startScreen.hidden = true;
    document.body.requestPointerLock();
}

startButton.addEventListener('click', startGame);

document.addEventListener('keydown', event => {
    if (event.code === 'Space' && !gameStarted && !event.target.closest('button')) {
        event.preventDefault();
        startGame();
    }
});

// Lighting
const sunlight = new THREE.DirectionalLight(0xffffff, 2);
sunlight.position.set(20, 30, 10);
scene.add(sunlight);

scene.add(new THREE.AmbientLight(0xffffff, 1));

// Ground
const groundGeometry = new THREE.PlaneGeometry(200, 200);
const groundMaterial = new THREE.MeshStandardMaterial({
    color: 0x355b32
});

const ground = new THREE.Mesh(groundGeometry, groundMaterial);
ground.rotation.x = -Math.PI / 2;
scene.add(ground);

// Trees
function createTree(x, z) {
    const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.3, 0.5, 4),
        new THREE.MeshStandardMaterial({ color: 0x654321 })
    );

    trunk.position.set(x, 2, z);
    scene.add(trunk);

    const leaves = new THREE.Mesh(
        new THREE.ConeGeometry(2, 5, 8),
        new THREE.MeshStandardMaterial({ color: 0x174d24 })
    );

    leaves.position.set(x, 5, z);
    scene.add(leaves);
}

for (let i = 0; i < 100; i++) {
    const x = (Math.random() - 0.5) * 100;
    const z = (Math.random() - 0.5) * 100;

    if (Math.abs(x) > 10 || Math.abs(z) > 10) {
        createTree(x, z);
    }
}

// Wooden cabin
const cabin = new THREE.Mesh(
    new THREE.BoxGeometry(8, 5, 7),
    new THREE.MeshStandardMaterial({ color: 0x754321 })
);

cabin.position.set(0, 2.5, -15);
scene.add(cabin);

// Cabin roof
const roof = new THREE.Mesh(
    new THREE.ConeGeometry(6, 4, 4),
    new THREE.MeshStandardMaterial({ color: 0x29221d })
);

roof.position.set(0, 7, -15);
roof.rotation.y = Math.PI / 4;
scene.add(roof);

// Movement
const keys = {};

document.addEventListener('keydown', e => {
    keys[e.key.toLowerCase()] = true;
});
document.addEventListener('keyup', e => keys[e.key.toLowerCase()] = false);

let yaw = 0;
let pitch = 0;

document.addEventListener('click', event => {
    if (gameStarted && !event.target.closest('#start-screen')) {
        document.body.requestPointerLock();
    }
});

document.addEventListener('mousemove', e => {
    if (document.pointerLockElement === document.body) {
        yaw -= e.movementX * 0.002;
        pitch -= e.movementY * 0.002;
        pitch = Math.max(-1.4, Math.min(1.4, pitch));
    }
});

function animate() {
    requestAnimationFrame(animate);

    camera.rotation.order = 'YXZ';
    camera.rotation.y = yaw;
    camera.rotation.x = pitch;

    const speed = 0.12;

    if (gameStarted && keys['w']) {
        camera.position.x -= Math.sin(yaw) * speed;
        camera.position.z -= Math.cos(yaw) * speed;
    }

    if (gameStarted && keys['s']) {
        camera.position.x += Math.sin(yaw) * speed;
        camera.position.z += Math.cos(yaw) * speed;
    }

    if (gameStarted && keys['a']) {
        camera.position.x -= Math.cos(yaw) * speed;
        camera.position.z += Math.sin(yaw) * speed;
    }

    if (gameStarted && keys['d']) {
        camera.position.x += Math.cos(yaw) * speed;
        camera.position.z -= Math.sin(yaw) * speed;
    }

    camera.position.y = 2;

    renderer.render(scene, camera);
}

animate();

window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
});

