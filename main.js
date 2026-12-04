import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

// ─────────────────────────────────────────────
// Scene setup
// ─────────────────────────────────────────────
const container = document.getElementById('canvas-container');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1a1d24);

const camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.1, 100);
camera.position.set(2.8, 1.6, 3.6);

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
container.appendChild(renderer.domElement);

// Controls
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 0.95, 0);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.minDistance = 1.5;
controls.maxDistance = 9;
controls.maxPolarAngle = Math.PI * 0.92;
controls.autoRotate = true;
controls.autoRotateSpeed = 1.1;

// ─────────────────────────────────────────────
// Lighting (studio)
// ─────────────────────────────────────────────
const hemi = new THREE.HemisphereLight(0xddeeff, 0x443322, 0.55);
scene.add(hemi);

const key = new THREE.DirectionalLight(0xfff5e6, 1.35);
key.position.set(3.5, 6, 4);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.camera.near = 0.5;
key.shadow.camera.far = 20;
key.shadow.camera.left = -4;
key.shadow.camera.right = 4;
key.shadow.camera.top = 4;
key.shadow.camera.bottom = -4;
key.shadow.bias = -0.0003;
scene.add(key);

const fill = new THREE.DirectionalLight(0xb0c4de, 0.45);
fill.position.set(-4, 2.5, -2);
scene.add(fill);

const rim = new THREE.DirectionalLight(0xffe8c8, 0.55);
rim.position.set(-1.5, 3, -5);
scene.add(rim);

// Ground
const groundGeo = new THREE.CircleGeometry(4.5, 64);
const groundMat = new THREE.MeshStandardMaterial({
  color: 0x2a2e38,
  roughness: 0.92,
  metalness: 0.05
});
const ground = new THREE.Mesh(groundGeo, groundMat);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

// Soft floor shadow disk
const shadowGeo = new THREE.CircleGeometry(0.85, 32);
const shadowMat = new THREE.MeshBasicMaterial({
  color: 0x000000,
  transparent: true,
  opacity: 0.35
});
const softShadow = new THREE.Mesh(shadowGeo, shadowMat);
softShadow.rotation.x = -Math.PI / 2;
softShadow.position.y = 0.01;
scene.add(softShadow);

// ─────────────────────────────────────────────
// Materials (dirty / weathered palette)
// ─────────────────────────────────────────────
const matSkin = new THREE.MeshStandardMaterial({
  color: 0xc4a07a,
  roughness: 0.78,
  metalness: 0.02
});

const matShirt = new THREE.MeshStandardMaterial({
  color: 0x8b6b4a,          // dirty faded work shirt
  roughness: 0.88,
  metalness: 0.0
});

const matOveralls = new THREE.MeshStandardMaterial({
  color: 0x3d4f6a,          // faded dirty denim
  roughness: 0.85,
  metalness: 0.05
});

const matStrap = new THREE.MeshStandardMaterial({
  color: 0x2c3a4f,
  roughness: 0.8,
  metalness: 0.05
});

const matBoots = new THREE.MeshStandardMaterial({
  color: 0x3a2c1f,
  roughness: 0.9,
  metalness: 0.08
});

const matHat = new THREE.MeshStandardMaterial({
  color: 0x4a3b2a,
  roughness: 0.92,
  metalness: 0.02
});

const matHair = new THREE.MeshStandardMaterial({
  color: 0x2a2118,
  roughness: 0.95,
  metalness: 0.0
});

// Dirt overlay helper (simple color variation via vertex colors not used – keep simple)
function makeMesh(geo, mat, cast = true, receive = true) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = cast;
  m.receiveShadow = receive;
  return m;
}

// ─────────────────────────────────────────────
// Character construction (A-pose default)
// Units roughly in meters, origin at feet
// ─────────────────────────────────────────────
const character = new THREE.Group();
scene.add(character);

// --- Legs ---
const legGeo = new THREE.CylinderGeometry(0.09, 0.11, 0.52, 12);
const leftLeg = makeMesh(legGeo, matOveralls);
leftLeg.position.set(-0.14, 0.26, 0);
character.add(leftLeg);

const rightLeg = makeMesh(legGeo, matOveralls);
rightLeg.position.set(0.14, 0.26, 0);
character.add(rightLeg);

// Boots
const bootGeo = new THREE.BoxGeometry(0.16, 0.14, 0.28);
const leftBoot = makeMesh(bootGeo, matBoots);
leftBoot.position.set(-0.14, 0.07, 0.04);
character.add(leftBoot);

const rightBoot = makeMesh(bootGeo, matBoots);
rightBoot.position.set(0.14, 0.07, 0.04);
character.add(rightBoot);

// Boot soles (slightly darker)
const soleMat = matBoots.clone();
soleMat.color.set(0x2a1f16);
const soleGeo = new THREE.BoxGeometry(0.17, 0.03, 0.30);
const leftSole = makeMesh(soleGeo, soleMat);
leftSole.position.set(-0.14, 0.015, 0.04);
character.add(leftSole);
const rightSole = makeMesh(soleGeo, soleMat);
rightSole.position.set(0.14, 0.015, 0.04);
character.add(rightSole);

// --- Torso / Overalls body ---
const torsoGeo = new THREE.BoxGeometry(0.42, 0.55, 0.24);
const torso = makeMesh(torsoGeo, matOveralls);
torso.position.set(0, 0.78, 0);
character.add(torso);

// Shirt upper (visible under straps)
const shirtGeo = new THREE.BoxGeometry(0.40, 0.28, 0.22);
const shirt = makeMesh(shirtGeo, matShirt);
shirt.position.set(0, 1.12, 0);
character.add(shirt);

// Overall straps
const strapGeo = new THREE.BoxGeometry(0.07, 0.42, 0.04);
const leftStrap = makeMesh(strapGeo, matStrap);
leftStrap.position.set(-0.13, 1.18, 0.11);
leftStrap.rotation.z = 0.12;
character.add(leftStrap);

const rightStrap = makeMesh(strapGeo, matStrap);
rightStrap.position.set(0.13, 1.18, 0.11);
rightStrap.rotation.z = -0.12;
character.add(rightStrap);

// Strap connectors on chest
const buckleGeo = new THREE.BoxGeometry(0.09, 0.06, 0.05);
const leftBuckle = makeMesh(buckleGeo, matStrap);
leftBuckle.position.set(-0.13, 0.98, 0.13);
character.add(leftBuckle);
const rightBuckle = makeMesh(buckleGeo, matStrap);
rightBuckle.position.set(0.13, 0.98, 0.13);
character.add(rightBuckle);

// --- Arms (A-pose default) ---
const upperArmGeo = new THREE.CylinderGeometry(0.06, 0.07, 0.28, 10);
const lowerArmGeo = new THREE.CylinderGeometry(0.055, 0.06, 0.26, 10);

const leftUpperArm = makeMesh(upperArmGeo, matShirt);
leftUpperArm.position.set(-0.32, 1.15, 0);
leftUpperArm.rotation.z = Math.PI / 2 + 0.35; // A-pose outward
character.add(leftUpperArm);

const leftLowerArm = makeMesh(lowerArmGeo, matSkin);
leftLowerArm.position.set(-0.52, 1.05, 0);
leftLowerArm.rotation.z = Math.PI / 2 + 0.15;
character.add(leftLowerArm);

const rightUpperArm = makeMesh(upperArmGeo, matShirt);
rightUpperArm.position.set(0.32, 1.15, 0);
rightUpperArm.rotation.z = -Math.PI / 2 - 0.35;
character.add(rightUpperArm);

const rightLowerArm = makeMesh(lowerArmGeo, matSkin);
rightLowerArm.position.set(0.52, 1.05, 0);
rightLowerArm.rotation.z = -Math.PI / 2 - 0.15;
character.add(rightLowerArm);

// Hands
const handGeo = new THREE.SphereGeometry(0.055, 10, 8);
const leftHand = makeMesh(handGeo, matSkin);
leftHand.position.set(-0.68, 1.0, 0);
leftHand.scale.set(1, 0.85, 0.7);
character.add(leftHand);

const rightHand = makeMesh(handGeo, matSkin);
rightHand.position.set(0.68, 1.0, 0);
rightHand.scale.set(1, 0.85, 0.7);
character.add(rightHand);

// --- Head ---
const headGeo = new THREE.SphereGeometry(0.135, 16, 14);
const head = makeMesh(headGeo, matSkin);
head.position.set(0, 1.48, 0);
head.scale.set(1, 1.08, 0.95);
character.add(head);

// Neck
const neckGeo = new THREE.CylinderGeometry(0.06, 0.07, 0.08, 10);
const neck = makeMesh(neckGeo, matSkin);
neck.position.set(0, 1.35, 0);
character.add(neck);

// Hair (simple cap of dark)
const hairGeo = new THREE.SphereGeometry(0.14, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55);
const hair = makeMesh(hairGeo, matHair);
hair.position.set(0, 1.52, 0);
character.add(hair);

// Hat
const hatBrimGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.025, 20);
const hatBrim = makeMesh(hatBrimGeo, matHat);
hatBrim.position.set(0, 1.60, 0);
character.add(hatBrim);

const hatCrownGeo = new THREE.CylinderGeometry(0.13, 0.145, 0.12, 16);
const hatCrown = makeMesh(hatCrownGeo, matHat);
hatCrown.position.set(0, 1.67, 0);
character.add(hatCrown);

// Nose (small)
const noseGeo = new THREE.BoxGeometry(0.03, 0.04, 0.04);
const nose = makeMesh(noseGeo, matSkin);
nose.position.set(0, 1.47, 0.12);
character.add(nose);

// Store pose parts for switching
const poseParts = {
  leftUpperArm,
  leftLowerArm,
  leftHand,
  rightUpperArm,
  rightLowerArm,
  rightHand
};

let currentPose = 'A'; // A or T

function setPose(pose) {
  currentPose = pose;
  if (pose === 'T') {
    // T-pose: arms horizontal
    leftUpperArm.position.set(-0.38, 1.18, 0);
    leftUpperArm.rotation.set(0, 0, Math.PI / 2);
    leftLowerArm.position.set(-0.64, 1.18, 0);
    leftLowerArm.rotation.set(0, 0, Math.PI / 2);
    leftHand.position.set(-0.82, 1.18, 0);

    rightUpperArm.position.set(0.38, 1.18, 0);
    rightUpperArm.rotation.set(0, 0, -Math.PI / 2);
    rightLowerArm.position.set(0.64, 1.18, 0);
    rightLowerArm.rotation.set(0, 0, -Math.PI / 2);
    rightHand.position.set(0.82, 1.18, 0);
  } else {
    // A-pose
    leftUpperArm.position.set(-0.32, 1.15, 0);
    leftUpperArm.rotation.set(0, 0, Math.PI / 2 + 0.35);
    leftLowerArm.position.set(-0.52, 1.05, 0);
    leftLowerArm.rotation.set(0, 0, Math.PI / 2 + 0.15);
    leftHand.position.set(-0.68, 1.0, 0);

    rightUpperArm.position.set(0.32, 1.15, 0);
    rightUpperArm.rotation.set(0, 0, -Math.PI / 2 - 0.35);
    rightLowerArm.position.set(0.52, 1.05, 0);
    rightLowerArm.rotation.set(0, 0, -Math.PI / 2 - 0.15);
    rightHand.position.set(0.68, 1.0, 0);
  }
}

// Initial A-pose
setPose('A');

// ─────────────────────────────────────────────
// UI handlers
// ─────────────────────────────────────────────
document.getElementById('btn-reset').addEventListener('click', () => {
  camera.position.set(2.8, 1.6, 3.6);
  controls.target.set(0, 0.95, 0);
  controls.update();
});

document.getElementById('btn-pose').addEventListener('click', () => {
  setPose(currentPose === 'A' ? 'T' : 'A');
});

const wireframeCb = document.getElementById('wireframe');
wireframeCb.addEventListener('change', () => {
  const enable = wireframeCb.checked;
  character.traverse((obj) => {
    if (obj.isMesh && obj.material) {
      obj.material.wireframe = enable;
    }
  });
});

const autoRotateCb = document.getElementById('auto-rotate');
autoRotateCb.addEventListener('change', () => {
  controls.autoRotate = autoRotateCb.checked;
});

// ─────────────────────────────────────────────
// Resize & render loop
// ─────────────────────────────────────────────
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

function animate() {
  requestAnimationFrame(animate);
  controls.update();
  renderer.render(scene, camera);
}
animate();

// Expose for console debugging if needed
window.__farmer = { scene, character, controls, setPose };
