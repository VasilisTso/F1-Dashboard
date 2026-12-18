// Build the Garage car models.
// Reads the original Sketchfab downloads from public/models/raw/ (gitignored),
// writes compressed, cleaned models to public/models/era-*.glb.
//
// Per model:
// - every texture is removed (they only hold plain colours, carbon patches
//   or the author's handwritten UV notes, never needed at runtime);
// - body panels and wings get one material named "livery" (tinted at runtime);
// - dark parts become "carbon", tyres become "tyre";
// - the car is turned so its nose points to +X, sits on y = 0, centred;
// - geometry is compressed with meshopt.
//
// Run: node scripts/build-garage-models.mjs

import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, weld, join, flatten, meshopt, getBounds } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import { stat } from 'node:fs/promises';

const RAW = 'public/models/raw';
const OUT = 'public/models';

const MODELS = [
  {
    src: 'f212.glb', out: 'era-2009.glb',
    livery: ['Body', 'FrontWing', 'RearWing', 'Part0'],
    frontWing: 'FrontWing',
  },
  {
    src: 'f221.glb', out: 'era-2017.glb',
    livery: ['MainBody', 'FrontWing', 'RearWing', 'Part1', 'Mirror1'],
    frontWing: 'FrontWing',
  },
  {
    src: 'f222.glb', out: 'era-2022.glb',
    livery: ['DRS', 'Front Wing', 'RearWing'],
    frontWing: 'Front Wing',
    // Wheel covers have no material in the source; keep them grey, not livery.
    rimMeshes: /^Cylinder\.0(05|07|12|14|25|26|28|29)$/,
  },
  {
    src: 'f226.glb', out: 'era-2026.glb',
    livery: ['RearWingLivery', 'FrontEndplateLivery', 'FrontWingLivery', 'RearEndplateLivery'],
    frontWing: 'FrontWingLivery',
  },
];

const CARBON = [0.07, 0.07, 0.07, 1];
const TYRE = [0.03, 0.03, 0.03, 1];

await MeshoptEncoder.ready;
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder });

for (const spec of MODELS) {
  const doc = await io.read(`${RAW}/${spec.src}`);
  const root = doc.getRoot();

  const livery = doc.createMaterial('livery')
    .setBaseColorFactor([1, 1, 1, 1]).setMetallicFactor(0.1).setRoughnessFactor(0.35)
    .setDoubleSided(true);

  // Find the nose direction before materials change: centre of the front wing.
  const frontNodes = [];
  for (const node of root.listNodes()) {
    const mesh = node.getMesh();
    if (mesh?.listPrimitives().some((p) => p.getMaterial()?.getName() === spec.frontWing)) frontNodes.push(node);
  }
  if (!frontNodes.length) throw new Error(`${spec.src}: front wing material "${spec.frontWing}" not found`);

  // Materials: drop textures, map to livery / carbon / tyre.
  for (const mat of root.listMaterials()) {
    if (mat === livery) continue;
    const name = mat.getName();
    for (const slot of ['BaseColor', 'Emissive', 'Normal', 'Occlusion', 'MetallicRoughness']) {
      mat[`set${slot}Texture`](null);
    }
    if (/^carbon/i.test(name)) mat.setName('carbon').setBaseColorFactor(CARBON);
    else if (/^tyre/i.test(name)) mat.setName('tyre').setBaseColorFactor(TYRE).setRoughnessFactor(0.8);
  }
  const rim = doc.createMaterial('rim')
    .setBaseColorFactor([0.45, 0.45, 0.45, 1]).setMetallicFactor(0.6).setRoughnessFactor(0.3);
  for (const mesh of root.listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const mat = prim.getMaterial();
      if (!mat && spec.rimMeshes?.test(mesh.getName())) prim.setMaterial(rim);
      else if (!mat || spec.livery.includes(mat.getName())) prim.setMaterial(livery);
    }
  }

  // Orientation: one root node holds the whole car; rotate it so the nose is +X.
  const scene = root.getDefaultScene() || root.listScenes()[0];
  const carBounds = getBounds(scene);
  const frontCentre = frontNodes
    .map((n) => getBounds(n))
    .reduce((acc, b) => acc.map((v, i) => v + (b.min[i] + b.max[i]) / 2 / frontNodes.length), [0, 0, 0]);
  const carCentre = carBounds.min.map((v, i) => (v + carBounds.max[i]) / 2);
  const dir = frontCentre.map((v, i) => v - carCentre[i]);
  // Angle around Y from the current nose direction to +X.
  const yaw = Math.atan2(dir[2], dir[0]); // rotate by +yaw around Y maps (cos, -, sin) to +X
  const pivot = doc.createNode('car');
  for (const child of scene.listChildren()) {
    scene.removeChild(child);
    pivot.addChild(child);
  }
  pivot.setRotation([0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)]);
  scene.addChild(pivot);
  // Re-centre on the ground after rotation.
  const b = getBounds(scene);
  pivot.setTranslation([
    -(b.min[0] + b.max[0]) / 2,
    -b.min[1],
    -(b.min[2] + b.max[2]) / 2,
  ]);

  await doc.transform(
    prune(),
    dedup(),
    flatten(),
    join(),
    weld(),
    meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
    prune(),
  );

  const outPath = `${OUT}/${spec.out}`;
  await io.write(outPath, doc);
  const after = getBounds(doc.getRoot().getDefaultScene() || doc.getRoot().listScenes()[0]);
  const size = (await stat(outPath)).size;
  const mats = doc.getRoot().listMaterials().map((m) => m.getName()).join(', ');
  console.log(
    `${spec.out}: ${(size / 1024).toFixed(0)} KB, yaw ${(yaw * 180 / Math.PI).toFixed(0)}°, ` +
    `size ${after.max.map((v, i) => (v - after.min[i]).toFixed(2)).join(' x ')}, materials: ${mats}`,
  );
}
