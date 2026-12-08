// Effets légers des actions : éclats instanciés, réaction des cibles et texte flottant.
// Une rafale = un seul draw call, sans ombres ni dépendance à un système de particules lourd.
import * as THREE from 'three';

const PALETTES = {
  tree: ['#A9764B', '#7A5233', '#6FA83B', '#4E8530'],
  rock: ['#A7A39B', '#7E7C78', '#FFF2B0'],
  tall_grass: ['#86B536', '#4E8530', '#B7E06A'],
  dirt: ['#8A6440', '#6B4A2D', '#EDE6D2'],
  seed: ['#E3D27A', '#9AD14F', '#FFF2B0'],
  wood: ['#C9A06A', '#8A5F37'],
};

const rand = (a, b) => a + Math.random() * (b - a);
const V_UP = new THREE.Vector3(0, 1, 0);
const _basis = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _scale = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _spin = new THREE.Quaternion();

export function createHitEffects(scene, root) {
  const particleGeometry = new THREE.BoxGeometry(1, 1, 1);
  const materials = new Map();
  const particles = [];
  const reactions = new Set();
  const labels = new Set();
  let disposed = false;

  function material(unshaded = false) {
    const key = unshaded ? 'flat' : 'lit';
    if (!materials.has(key)) {
      materials.set(key, unshaded
        ? new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true })
        : new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true }));
    }
    return materials.get(key);
  }

  function popText(position, text, color = '#5A3F2B', size = 38) {
    if (disposed) return;
    const node = document.createElement('div');
    node.textContent = text;
    Object.assign(node.style, {
      position: 'absolute', left: '0', top: '0', zIndex: '24', pointerEvents: 'none',
      whiteSpace: 'nowrap', fontFamily: 'Fredoka, sans-serif', fontWeight: '700', fontSize: `${size}px`,
      color, WebkitTextStroke: '5px #fff', paintOrder: 'stroke fill',
      textShadow: '0 2px 4px rgba(90,63,43,.12)', transform: 'translate(-50%,-50%) scale(.75)', opacity: '1',
    });
    root.appendChild(node);
    labels.add({ node, position: position.clone(), age: 0, life: 0.9 });
  }

  function burst(position, { count = 12, kind = 'tree', direction = V_UP, spread = 100, speed = [1.2, 3.2], gravity = 7, life = 0.7, size = [0.06, 0.12], unshaded = false } = {}) {
    if (disposed || count <= 0) return;
    const mesh = new THREE.InstancedMesh(particleGeometry, material(unshaded), count);
    mesh.frustumCulled = false;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    const palette = PALETTES[kind] || PALETTES.tree;
    const dir = direction.clone().normalize();
    const helper = Math.abs(dir.y) < 0.9 ? V_UP : new THREE.Vector3(1, 0, 0);
    const tangent = new THREE.Vector3().crossVectors(dir, helper).normalize();
    const bitangent = new THREE.Vector3().crossVectors(dir, tangent).normalize();
    const cone = Math.cos(THREE.MathUtils.degToRad(spread * 0.5));
    const data = [];
    for (let i = 0; i < count; i++) {
      const cosA = rand(cone, 1);
      const sinA = Math.sqrt(1 - cosA * cosA);
      const phi = rand(0, Math.PI * 2);
      const velocity = dir.clone().multiplyScalar(cosA)
        .addScaledVector(tangent, sinA * Math.cos(phi))
        .addScaledVector(bitangent, sinA * Math.sin(phi))
        .multiplyScalar(rand(speed[0], speed[1]));
      const color = palette[Math.floor(Math.random() * palette.length)];
      mesh.setColorAt(i, new THREE.Color(color));
      data.push({
        position: position.clone().add(new THREE.Vector3(rand(-0.06, 0.06), rand(-0.02, 0.08), rand(-0.06, 0.06))),
        velocity,
        baseSize: rand(size[0], size[1]),
        rotation: new THREE.Quaternion().setFromAxisAngle(dir, rand(0, Math.PI * 2)),
      });
    }
    scene.add(mesh);
    particles.push({ mesh, data, age: 0, life, gravity });
  }

  function hitTarget(target, from, { kind, lethal = false } = {}) {
    const center = target.position.clone();
    const away = center.clone().sub(from).setY(0);
    if (away.lengthSq() < 0.001) away.set(0, 0, -1); else away.normalize();
    const radius = target.userData.radius || 0.35;
    const contact = center.clone().addScaledVector(away, -radius).add(new THREE.Vector3(0, kind === 'tree' ? 0.95 : kind === 'rock' ? 0.42 : 0.5, 0));
    if (lethal) {
      if (kind === 'tree') {
        burst(center.clone().add(new THREE.Vector3(0, 2.4, 0)), { count: 18, kind, spread: 180, speed: [0.8, 2.9], gravity: 4, life: 1, size: [0.06, 0.15] });
        burst(contact, { count: 12, kind: 'wood', direction: away.clone().negate().add(new THREE.Vector3(0, 0.45, 0)), spread: 90, speed: [1.4, 3.6], gravity: 9, life: 0.8 });
        popText(center.clone().add(new THREE.Vector3(0, 2.8, 0)), 'Timber !', '#5A3F2B');
      } else if (kind === 'rock') {
        burst(contact, { count: 25, kind, spread: 150, speed: [1.5, 4.3], gravity: 9, life: 0.8, size: [0.05, 0.13] });
        popText(center.clone().add(new THREE.Vector3(0, 1.2, 0)), 'Crac !', '#5A3F2B');
      } else {
        burst(center.clone().add(new THREE.Vector3(0, 0.35, 0)), { count: 18, kind, spread: 100, speed: [1.3, 3.3], gravity: 6, life: 0.8, size: [0.025, 0.09] });
      }
      reactions.add({ target, kind, age: 0, life: kind === 'tree' ? 0.62 : 0.25, lethal: true, away, basePosition: center, baseRotation: target.rotation.clone(), baseScale: target.scale.clone() });
      return;
    }
    const count = kind === 'tree' ? 8 : kind === 'rock' ? 10 : 12;
    burst(contact, { count, kind, direction: away.clone().negate().add(new THREE.Vector3(0, 0.5, 0)), spread: 80, speed: [1.2, 3.2], gravity: 8, life: 0.65 });
    if (kind === 'rock') burst(contact, { count: 5, kind, spread: 150, speed: [2.4, 4.5], gravity: 4, life: 0.25, size: [0.025, 0.06], unshaded: true });
    popText(contact.clone().add(new THREE.Vector3(0, 0.55, 0)), kind === 'tree' ? 'Toc !' : kind === 'rock' ? 'Clang !' : 'Fshh !', kind === 'tall_grass' ? '#2E9C78' : '#5A3F2B', 34);
    reactions.add({ target, kind, age: 0, life: 0.62, lethal: false, away, baseRotation: target.rotation.clone(), baseScale: target.scale.clone() });
  }

  function miss(position, wrong = false) {
    if (wrong) {
      burst(position.clone().add(new THREE.Vector3(0, 0.7, 0)), { count: 8, kind: 'seed', spread: 130, speed: [2, 4], gravity: 4, life: 0.3, size: [0.025, 0.05], unshaded: true });
      popText(position.clone().add(new THREE.Vector3(0, 1.3, 0)), 'Tink…', '#8A7355', 34);
    } else {
      burst(position.clone().add(new THREE.Vector3(0, 0.12, 0)), { count: 7, kind: 'dirt', spread: 110, speed: [0.4, 1.3], gravity: 1, life: 0.4, size: [0.035, 0.07] });
    }
  }

  function dig(position) {
    burst(position.clone().add(new THREE.Vector3(0, 0.05, 0)), { count: 18, kind: 'dirt', direction: V_UP, spread: 55, speed: [1.7, 3.8], gravity: 10, life: 0.75, size: [0.045, 0.1] });
    popText(position.clone().add(new THREE.Vector3(0, 1, 0)), 'Pof !');
  }

  function sow(position, from) {
    const dir = position.clone().sub(from).setY(0);
    if (dir.lengthSq() < 0.001) dir.set(0, 0, -1); else dir.normalize();
    burst(from.clone().add(new THREE.Vector3(0, 0.9, 0)).addScaledVector(dir, 0.4), { count: 22, kind: 'seed', direction: dir.add(new THREE.Vector3(0, 0.5, 0)), spread: 55, speed: [1.2, 3.1], gravity: 6, life: 0.75, size: [0.025, 0.045], unshaded: true });
    popText(position.clone().add(new THREE.Vector3(0, 1.2, 0)), 'Pshh !', '#2E9C78');
  }

  function reward(position, amount, itemName) {
    popText(position.clone().add(new THREE.Vector3(0, 1.55, 0)), `+${amount} ${itemName}`, '#2E9C78', 36);
  }

  function update(delta, camera) {
    if (disposed) return [];
    for (let i = particles.length - 1; i >= 0; i--) {
      const fx = particles[i];
      fx.age += delta;
      const t = Math.min(1, fx.age / fx.life);
      for (let j = 0; j < fx.data.length; j++) {
        const p = fx.data[j];
        p.velocity.y -= fx.gravity * delta;
        p.position.addScaledVector(p.velocity, delta);
        const s = Math.max(0.001, p.baseSize * (1 - t) ** 0.72);
        _pos.copy(p.position);
        _scale.set(s, s, s);
        _quat.copy(p.rotation).multiply(_spin.setFromAxisAngle(V_UP, delta * 2));
        _basis.compose(_pos, _quat, _scale);
        fx.mesh.setMatrixAt(j, _basis);
      }
      fx.mesh.instanceMatrix.needsUpdate = true;
      if (fx.age >= fx.life) {
        scene.remove(fx.mesh);
        particles.splice(i, 1);
      }
    }

    for (const effect of [...reactions]) {
      effect.age += delta;
      const t = Math.min(1, effect.age / effect.life);
      const { target } = effect;
      if (target.parent) {
        if (effect.lethal) {
          if (effect.kind === 'tree') {
            const angle = 1.42 * t * t;
            target.rotation.x = effect.baseRotation.x + effect.away.z * angle;
            target.rotation.z = effect.baseRotation.z - effect.away.x * angle;
          }
          const s = effect.kind === 'tree' ? Math.max(0.001, 1 - Math.max(0, t - 0.36) / 0.64) : Math.max(0.001, 1 - t);
          target.scale.copy(effect.baseScale).multiplyScalar(s);
        } else {
          const wave = Math.sin(Math.PI * Math.min(1, t * 2.2)) * (1 - t);
          const amount = effect.kind === 'tree' ? 0.07 : effect.kind === 'rock' ? 0.12 : 0.22;
          target.rotation.z = effect.baseRotation.z + amount * wave * (effect.away.x >= 0 ? 1 : -1);
          target.scale.set(effect.baseScale.x * (1 + amount * 0.18 * wave), effect.baseScale.y * (1 - amount * 0.2 * wave), effect.baseScale.z * (1 + amount * 0.18 * wave));
        }
      }
      if (effect.age >= effect.life) {
        if (effect.lethal && target.parent) target.removeFromParent();
        else if (target.parent) { target.rotation.copy(effect.baseRotation); target.scale.copy(effect.baseScale); }
        reactions.delete(effect);
      }
    }

    const rect = root.getBoundingClientRect();
    const scale = rect.width / (root.offsetWidth || 1920) || 1;
    for (const item of [...labels]) {
      item.age += delta;
      const projected = item.position.clone().project(camera);
      const x = ((projected.x + 1) * 0.5 * rect.width + rect.left - rect.left) / scale;
      const y = ((1 - projected.y) * 0.5 * rect.height) / scale;
      const t = Math.min(1, item.age / item.life);
      item.node.style.left = `${x}px`;
      item.node.style.top = `${y - t * 48}px`;
      item.node.style.opacity = String(Math.max(0, 1 - Math.max(0, t - 0.55) / 0.45));
      item.node.style.transform = `translate(-50%,-50%) scale(${0.78 + Math.min(0.22, t * 0.8)})`;
      if (projected.z < -1 || projected.z > 1) item.node.style.opacity = '0';
      if (item.age >= item.life) { item.node.remove(); labels.delete(item); }
    }
  }

  function dispose() {
    disposed = true;
    for (const fx of particles) scene.remove(fx.mesh);
    for (const item of labels) item.node.remove();
    for (const effect of reactions) {
      if (!effect.lethal && effect.target.parent) { effect.target.rotation.copy(effect.baseRotation); effect.target.scale.copy(effect.baseScale); }
    }
    particles.length = 0;
    labels.clear();
    reactions.clear();
    particleGeometry.dispose();
    materials.forEach((m) => m.dispose());
  }

  return { hitTarget, miss, dig, sow, reward, update, dispose };
}
