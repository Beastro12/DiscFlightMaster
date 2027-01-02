import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

export interface Order {
  url: string;
  /** where the leaves are in their picture: white on black */
  mask: string;
  /** part of the model to use, or null for all of it */
  node: string | null;
  /** size of one picture, and how many stand next to each other */
  cw: number;
  ch: number;
  cols: number;
  /** sides to photograph, directions of sky light, and pixels measured per pixel, each way */
  views: number;
  skies: number;
  fine: number;
  /** names of the materials that are leaves, and how much light comes through one, against what it throws back */
  leaf: string;
  through: number;
  sun: [number, number, number];
}

/** Photographs one tree from all sides. Sun, sky and grass light each throw their own shadows and are added up. */
async function bake(o: Order) {
  const leafy = new RegExp(o.leaf, "i");
  const gltf = await new GLTFLoader().loadAsync(o.url);
  const cutOut = await new THREE.TextureLoader().loadAsync(o.mask);
  cutOut.flipY = false;
  cutOut.wrapS = cutOut.wrapT = THREE.RepeatWrapping;
  cutOut.anisotropy = 8;
  const seed = { value: 0 };
  const model = o.node ? gltf.scene.getObjectByName(o.node)! : gltf.scene;
  model.position.set(0, 0, 0);
  const tree = new THREE.Group();
  tree.add(model);
  tree.rotation.x = Math.PI / 2; // up is z here
  tree.updateMatrixWorld(true);
  const meshes: THREE.Mesh[] = [];
  tree.traverse((m) => {
    if (m instanceof THREE.Mesh) meshes.push(m);
  });

  // the foot of the trunk stands in the middle of the picture
  const box = new THREE.Box3().setFromObject(tree);
  const h = box.max.z - box.min.z;
  const foot = new THREE.Vector3();
  let found = 0;
  const p = new THREE.Vector3();
  for (const m of meshes) {
    const points = m.geometry.attributes.position!;
    for (let i = 0; i < points.count; i += Math.max(1, Math.floor(points.count / 60000))) {
      p.fromBufferAttribute(points, i).applyMatrix4(m.matrixWorld);
      if (p.z >= box.min.z + h * 0.06) continue;
      foot.add(p);
      found++;
    }
  }
  foot.divideScalar(Math.max(1, found));
  const rad = Math.max(
    ...[box.min.x - foot.x, box.max.x - foot.x, box.min.y - foot.y, box.max.y - foot.y].map(Math.abs),
  );
  const hold = new THREE.Group();
  tree.position.set(-foot.x, -foot.y, -box.min.z);
  hold.add(tree);
  const wide = Math.min(2 * rad, (h * o.cw) / o.ch); // may crop a stray twig
  const cell = Math.max((wide * o.ch) / o.cw, h * 1.01);
  const width = (cell * o.cw) / o.ch;

  const renderer = new THREE.WebGLRenderer({ antialias: false, alpha: true });
  renderer.setPixelRatio(1);
  renderer.autoClear = false;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  const scene = new THREE.Scene();
  scene.add(hold);

  const materials = new Set<THREE.MeshPhysicalMaterial>();
  for (const m of meshes) {
    m.castShadow = m.receiveShadow = true;
    m.frustumCulled = false;
    materials.add(m.material as THREE.MeshPhysicalMaterial);
  }
  for (const m of materials) {
    const leaf = leafy.test(m.name);
    Object.assign(m, { metalness: 0, metalnessMap: null, aoMap: null, roughness: 1, roughnessMap: null });
    Object.assign(m, { envMapIntensity: 0, specularIntensity: 0 });
    if (m.map) m.map.anisotropy = 8;
    if (leaf) {
      Object.assign(m, { alphaMap: cutOut, alphaTest: 0.4, transparent: false });
      m.side = m.shadowSide = THREE.DoubleSide;
    }
    // Light also shines through a leaf, and comes out yellower.
    m.onBeforeCompile = (s) => {
      // A needle is thinner than a pixel. Every pass keeps another share of the dots, so that together they add up to it.
      s.uniforms.seed = seed;
      if (leaf)
        s.fragmentShader = s.fragmentShader
          .replace("void main() {", "uniform float seed;\nvoid main() {")
          .replace(
            "#include <alphatest_fragment>",
            "if (diffuseColor.a < 0.02 + 0.98 * fract(52.9829189 * fract(dot(gl_FragCoord.xy + 5.588238 * seed, vec2(0.06711056, 0.00583715))))) discard;",
          );
      s.fragmentShader = s.fragmentShader.replace(
        "#include <lights_physical_pars_fragment>",
        `#include <lights_physical_pars_fragment>
        void RE_Direct_Leaf(const in IncidentLight directLight, const in vec3 geometryPosition,
          const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal,
          const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
          float c = dot(geometryNormal, directLight.direction);
          float k = c > 0.0 ? c : ${leaf ? `-${o.through.toFixed(2)} * c` : "0.0"};
          k = mix(k, 0.45, ${leaf ? "0.45" : "0.0"});
          reflectedLight.directDiffuse += k * directLight.color * BRDF_Lambert(material.diffuseColor)
            * ${leaf ? "mix(vec3(1.0), vec3(1.12, 1.18, 0.62), step(c, 0.0))" : "1.0"};
        }
        #undef RE_Direct
        #define RE_Direct RE_Direct_Leaf`,
      );
    };
  }

  const reach = Math.hypot(cell / 2, width / 2) * 1.05;
  const light = new THREE.DirectionalLight("#fff", Math.PI);
  light.castShadow = true;
  light.shadow.mapSize.set(4096, 4096);
  const view = { left: -reach, right: reach, top: reach, bottom: -reach, near: 0.1, far: 4 * reach };
  Object.assign(light.shadow.camera, view);
  light.shadow.camera.updateProjectionMatrix();
  light.shadow.bias = -0.0006;
  light.shadow.normalBias = (0.012 * h) / 10;
  light.shadow.radius = 1.5;
  light.target.position.set(0, 0, h / 2);
  scene.add(light, light.target);

  const lamps: { from: THREE.Vector3; colour: THREE.Color }[] = [
    { from: new THREE.Vector3(...o.sun).normalize(), colour: new THREE.Color(2.5, 2.36, 2.08) },
  ];
  // sky: evenly spread over the upper half
  const heights = Array.from({ length: o.skies }, (_, i) => 0.12 + (0.86 * (i + 0.5)) / o.skies);
  const share = 1.15 / heights.reduce((a, b) => a + b, 0);
  heights.forEach((z, i) => {
    const a = i * 2.39996;
    const q = Math.sqrt(1 - z * z);
    const colour = new THREE.Color(0.78, 0.93, 1.18).multiplyScalar(share);
    lamps.push({ from: new THREE.Vector3(q * Math.cos(a), q * Math.sin(a), z), colour });
  });
  // light from the grass comes from below
  for (const a of [0.7, 0.7 + Math.PI]) {
    const from = new THREE.Vector3(Math.cos(a) * 0.8, Math.sin(a) * 0.8, -0.6).normalize();
    lamps.push({ from, colour: new THREE.Color(0.15, 0.2, 0.07) });
  }

  const [w, tall] = [o.cw * o.fine, o.ch * o.fine];
  const one = new THREE.WebGLRenderTarget(w, tall, { type: THREE.HalfFloatType });
  const sums = Array.from(
    { length: o.views },
    () => new THREE.WebGLRenderTarget(o.cw, o.ch, { type: THREE.FloatType, depthBuffer: false }),
  );
  const add = new THREE.Scene();
  add.add(
    new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        uniforms: { t: { value: one.texture } },
        vertexShader: "varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
        fragmentShader: `uniform sampler2D t;
        varying vec2 u;
        void main() {
          vec4 c = vec4(0.0);
          for (int i = 0; i < ${o.fine}; i++)
            for (int j = 0; j < ${o.fine}; j++)
              c += texture2D(t, u + (vec2(i, j) - ${((o.fine - 1) / 2).toFixed(1)}) / vec2(${w}.0, ${tall}.0));
          gl_FragColor = c / ${o.fine * o.fine}.0;
        }`,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneFactor,
        blendEquation: THREE.AddEquation,
        depthTest: false,
        depthWrite: false,
        premultipliedAlpha: true,
      }),
    ),
  );

  const camera = new THREE.OrthographicCamera(-width / 2, width / 2, cell, 0, 0.1, 8 * (cell + rad));
  camera.up.set(0, 0, 1);
  const gl = renderer.getContext();
  for (const [n, lamp] of lamps.entries()) {
    light.position.copy(light.target.position).addScaledVector(lamp.from, 2 * reach);
    light.color.copy(lamp.colour);
    renderer.shadowMap.needsUpdate = true;
    seed.value = n;
    for (let v = 0; v < o.views; v++) {
      const a = (v / o.views) * 2 * Math.PI;
      const away = 3 * (cell + rad);
      camera.position.set(Math.cos(a) * away, Math.sin(a) * away, 0);
      camera.lookAt(0, 0, 0);
      camera.updateMatrixWorld();
      renderer.setRenderTarget(one);
      renderer.setClearColor(0, 0);
      renderer.clear();
      renderer.render(scene, camera);
      renderer.setRenderTarget(sums[v]!);
      if (n === 0) renderer.clear();
      renderer.render(add, new THREE.Camera());
    }
    // reading one pixel waits for the drawing to be done
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    Object.assign(window, { progress: `${n + 1}/${lamps.length}` });
  }

  // A canvas spoils colour where it is clear, so colour and mask come out as two pictures. Colour: linear light under
  // a square root.
  const sheet = document.createElement("canvas");
  sheet.width = o.cw * o.cols;
  sheet.height = o.ch * Math.ceil(o.views / o.cols);
  const context = sheet.getContext("2d")!;
  const colour = context.createImageData(sheet.width, sheet.height);
  const mask = context.createImageData(sheet.width, sheet.height);
  const out = new Float32Array(o.cw * o.ch * 4);
  for (let v = 0; v < o.views; v++) {
    renderer.readRenderTargetPixels(sums[v]!, 0, 0, o.cw, o.ch, out);
    const [left, top] = [(v % o.cols) * o.cw, Math.floor(v / o.cols) * o.ch];
    for (let i = 0; i < o.cw * o.ch; i++) {
      const [x, y] = [i % o.cw, Math.floor(i / o.cw)];
      const to = ((top + o.ch - 1 - y) * sheet.width + left + x) * 4;
      const alpha = out[i * 4 + 3]! / lamps.length;
      for (let c = 0; c < 3; c++) {
        colour.data[to + c] = 255 * Math.sqrt(Math.min(1, alpha > 0 ? out[i * 4 + c]! / alpha : 0));
        mask.data[to + c] = 255 * Math.min(1, alpha);
      }
      colour.data[to + 3] = mask.data[to + 3] = 255;
    }
  }
  const png = (data: ImageData) => {
    context.putImageData(data, 0, 0);
    return sheet.toDataURL("image/png");
  };
  const info = { height: h, width, cell, rad, cols: o.cols, views: o.views, cw: o.cw, ch: o.ch };
  return { colour: png(colour), alpha: png(mask), info };
}

Object.assign(window, { bake });
