// Ciel, soleil, lumière ambiante et brume du terrain (port de _build_world dans game_world.gd).
import * as THREE from 'three';

const SKY_TOP = '#93AFD8';
const SKY_HORIZON = '#F3C6C0';
const GROUND_HORIZON = '#F3C6C0';
const GROUND_BOTTOM = '#F3C6C0';
const SKY_CURVE = 0.15;
const GROUND_CURVE = 0.02;
const SUN_ANGLE_MAX = THREE.MathUtils.degToRad(30);
const SUN_SIZE = THREE.MathUtils.degToRad(0.5);
const SUN_CURVE = 0.15;
const AMBIENT_ENERGY = 0.9;
const SUN_COLOR = '#FFD596';
const SUN_ENERGY = 1.25;
const SUN_PITCH = -34; // soleil bas : ombres longues
const SUN_YAW = -58;
const FOG_COLOR = '#EBC3BC';
const FOG_DENSITY = 0.009;
const SHADOW_HALF = 22; // demi-taille de la zone d'ombres autour du point regardé
const SKY_RADIUS = 1000;

// Brume exponentielle comme Godot (1 - e^(-d·x)) au lieu du carré de three.js.
// Seuls les décors du jeu utilisent FogExp2 : les autres scènes ne sont pas touchées.
const FOG_EXP2 = 'exp( - fogDensity * fogDensity * vFogDepth * vFogDepth )';
if (THREE.ShaderChunk.fog_fragment.includes(FOG_EXP2)) {
  THREE.ShaderChunk.fog_fragment = THREE.ShaderChunk.fog_fragment.replace(FOG_EXP2, 'exp( - fogDensity * vFogDepth )');
}

const SKY_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww; // toujours tout au fond
}
`;

// Même calcul que le ProceduralSkyMaterial de Godot (couleurs en linéaire).
const SKY_FRAG = /* glsl */ `
#define PI 3.141592653589793
uniform vec3 skyTop;
uniform vec3 skyHorizon;
uniform vec3 groundHorizon;
uniform vec3 groundBottom;
uniform vec3 sunDir;
uniform vec3 sunColor;
uniform float sunSize;
uniform float sunMax;
varying vec3 vDir;
void main() {
  vec3 dir = normalize(vDir);
  float vAngle = acos(clamp(dir.y, -1.0, 1.0));
  float c = 1.0 - vAngle / (PI * 0.5);
  vec3 sky = mix(skyHorizon, skyTop, clamp(1.0 - pow(1.0 - c, 1.0 / ${SKY_CURVE.toFixed(3)}), 0.0, 1.0));
  float sunAngle = acos(clamp(dot(sunDir, dir), -1.0, 1.0));
  if (sunAngle < sunSize) {
    sky = sunColor;
  } else if (sunAngle < sunMax) {
    float c2 = (sunAngle - sunSize) / (sunMax - sunSize);
    sky = mix(sunColor, sky, clamp(1.0 - pow(1.0 - c2, 1.0 / ${SUN_CURVE.toFixed(3)}), 0.0, 1.0));
  }
  float g = (vAngle - PI * 0.5) / (PI * 0.5);
  vec3 ground = mix(groundHorizon, groundBottom, clamp(1.0 - pow(1.0 - g, 1.0 / ${GROUND_CURVE.toFixed(3)}), 0.0, 1.0));
  gl_FragColor = vec4(mix(ground, sky, step(0.0, dir.y)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

const lin = (hex) => new THREE.Color(hex); // three convertit les couleurs hexadécimales en linéaire

/** Lumière reçue d'en haut par une surface horizontale sous ce ciel (moyenne pondérée par le cosinus). */
function skyIrradiance() {
  const top = lin(SKY_TOP);
  const hor = lin(SKY_HORIZON);
  const out = new THREE.Color(0, 0, 0);
  let wsum = 0;
  const N = 64;
  for (let i = 0; i < N; i++) {
    const theta = ((i + 0.5) / N) * (Math.PI / 2); // angle depuis le zénith
    const w = Math.cos(theta) * Math.sin(theta);
    const c = 1 - theta / (Math.PI / 2);
    const t = THREE.MathUtils.clamp(1 - Math.pow(1 - c, 1 / SKY_CURVE), 0, 1);
    out.r += w * (hor.r + (top.r - hor.r) * t);
    out.g += w * (hor.g + (top.g - hor.g) * t);
    out.b += w * (hor.b + (top.b - hor.b) * t);
    wsum += w;
  }
  return out.multiplyScalar(1 / wsum);
}

/**
 * Installe le ciel, la lumière et la brume dans `scene`.
 * Renvoie { update(camera, focus, forward), dispose() } : le ciel suit la caméra
 * et la zone d'ombres suit le point regardé.
 */
export function createEnvironment(scene) {
  const rad = THREE.MathUtils.degToRad;
  const sunDir = new THREE.Vector3(0, 0, 1).applyEuler(new THREE.Euler(rad(SUN_PITCH), rad(SUN_YAW), 0, 'YXZ')).normalize();

  const skyMat = new THREE.ShaderMaterial({
    vertexShader: SKY_VERT,
    fragmentShader: SKY_FRAG,
    uniforms: {
      skyTop: { value: lin(SKY_TOP) },
      skyHorizon: { value: lin(SKY_HORIZON) },
      groundHorizon: { value: lin(GROUND_HORIZON) },
      groundBottom: { value: lin(GROUND_BOTTOM) },
      sunDir: { value: sunDir },
      sunColor: { value: lin(SUN_COLOR).multiplyScalar(SUN_ENERGY) },
      sunSize: { value: SUN_SIZE },
      sunMax: { value: SUN_ANGLE_MAX },
    },
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(SKY_RADIUS, 32, 16), skyMat);
  sky.frustumCulled = false;
  sky.renderOrder = -1;
  scene.add(sky);

  // Lumière ambiante du ciel (énergie Godot × π, comme pour le studio du personnage).
  const hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, AMBIENT_ENERGY * Math.PI);
  hemi.color.copy(skyIrradiance());
  hemi.groundColor.copy(lin(GROUND_BOTTOM));
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(SUN_COLOR, SUN_ENERGY * Math.PI);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -SHADOW_HALF, right: SHADOW_HALF, top: SHADOW_HALF, bottom: -SHADOW_HALF, near: 1, far: 140 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.04;
  scene.add(sun);
  scene.add(sun.target);

  scene.fog = new THREE.FogExp2(FOG_COLOR, FOG_DENSITY);

  const center = new THREE.Vector3();
  const texel = (SHADOW_HALF * 2) / 2048;
  return {
    sun,
    update(camera, focus, forward) {
      camera.getWorldPosition(sky.position);
      // Zone d'ombres un peu devant le point regardé, calée sur les texels pour ne pas scintiller.
      center.copy(focus).addScaledVector(forward, SHADOW_HALF * 0.45);
      center.x = Math.round(center.x / texel) * texel;
      center.z = Math.round(center.z / texel) * texel;
      center.y = 0;
      sun.target.position.copy(center);
      sun.position.copy(center).addScaledVector(sunDir, 70);
    },
    dispose() {
      sky.geometry.dispose();
      skyMat.dispose();
      sun.shadow.map?.dispose();
    },
  };
}
