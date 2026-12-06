/*
 * PS2 Startup - Three.js Recreation by Roi (2021)
 * Source: https://github.com/roibot10/PS2-Startup-ThreeJS
 *
 * Visual tuning for the LuCI theme:
 * - 20 opaque gray/blue cuboids, tripled in length with their far ends fading
 *   into black, arranged like the Sony PS2 boot video
 * - three refractive glass cubes inspired by Shadertoy XXsXRl
 * - four hazy comets ported from the three-comet-trail snippet: recycled
 *   particle pools with a soft radial glow, age-to-black fading, elliptical
 *   paths with fast/slow halves that also spin around the vertical axis;
 *   the head is only slightly wider than its trail
 * - central blue smoke inspired by Shadertoy MdyGzR: a still circular cloud
 *   that fades out once the camera has finished pushing in
 * - pure black background
 * - integration adapters: provided canvas, local static assets, no reload,
 *   one-shot playback, and an onFrame() hook for the login timing.
 */
(function (global) {

let renderer, scene, camera;

let fogMaterial;
var smokeMeshes = [];

let floating1, floating2, floating3;

var orbs = [];
var glowTexture;
var fogFade = 1;             // latched smoke fade, never restored after the push-in

// Ported from the three-comet-trail snippet: a fixed particle pool per comet.
var COMET_TRAIL_LENGTH = 200;
var COMET_FADE_SPEED = 0.005;
var COMET_POINT_SIZE = 0.95;      // thin trail blobs (world units)
var ORB_SPEED_WARP = 0.68;        // 0.32x..1.68x speed around the ellipse

// Start the clock a little into the paths so every comet already has a
// travelled arc behind it on the very first frame, instead of a dot at t=0.
var t = 1.5;
// Phones see the orbs sweep across a much narrower viewport, so halve their
// pace there while leaving the rest of the boot timeline untouched.
var ORB_TIME_SCALE = (window.innerWidth <= 640 ||
	/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)) ? 0.5 : 1.0;
var orbT = t;

// Fixed 20-block layout, measured from the reference PS2 boot video.
// x/y are screen-space-ish world coordinates; sz gives the perspective extrusion.
var STATIC_BLOCKS = [
    { x: -10.5, y: -2.2, z:  1.5, sx: 1.5, sy: 0.9, sz: 6.5, tone: 2 },
    { x: -8.0, y: -5.6, z:  0.5, sx: 1.0, sy: 0.8, sz: 5.0, tone: 0 },
    { x: -5.4, y: -6.2, z: -0.5, sx: 0.9, sy: 0.9, sz: 4.0, tone: 1 },
    { x: -2.6, y: -3.8, z:  1.0, sx: 0.8, sy: 1.6, sz: 7.0, tone: 0 },
    { x: -8.4, y:  4.6, z: -2.0, sx: 1.0, sy: 1.0, sz: 4.0, tone: 2 },
    { x: -4.8, y:  5.8, z:  0.0, sx: 0.8, sy: 0.9, sz: 3.0, tone: 1 },
    { x: -5.6, y:  1.2, z:  1.5, sx: 0.9, sy: 0.9, sz: 5.0, tone: 1 },
    { x: -9.2, y:  1.4, z: -1.0, sx: 0.8, sy: 0.8, sz: 4.0, tone: 2 },
    { x: -1.4, y:  7.0, z: -1.0, sx: 0.8, sy: 2.2, sz: 6.0, tone: 1 },
    { x: -0.8, y:  2.8, z:  2.0, sx: 1.0, sy: 1.0, sz: 6.0, tone: 1 },
    { x:  2.4, y:  0.8, z:  2.5, sx: 1.4, sy: 0.9, sz: 7.0, tone: 1 },
    { x:  7.6, y:  6.2, z: -2.0, sx: 1.0, sy: 1.0, sz: 5.0, tone: 2 },
    { x:  8.4, y:  3.4, z:  0.0, sx: 0.9, sy: 0.9, sz: 4.0, tone: 1 },
    { x:  9.4, y:  1.2, z:  1.0, sx: 1.5, sy: 1.1, sz: 8.0, tone: 1 },
    { x:  5.4, y: -0.4, z: -1.0, sx: 0.8, sy: 0.8, sz: 4.0, tone: 2 },
    { x:  7.8, y: -2.6, z:  1.0, sx: 0.8, sy: 1.4, sz: 6.0, tone: 0 },
    { x:  9.8, y: -5.0, z:  0.0, sx: 1.2, sy: 0.8, sz: 7.0, tone: 1 },
    { x: -2.4, y: -6.4, z:  1.0, sx: 0.9, sy: 0.9, sz: 5.0, tone: 0 },
    { x:  0.6, y: -5.4, z:  0.0, sx: 0.8, sy: 0.9, sz: 4.0, tone: 1 },
    { x: -4.2, y: -1.8, z:  2.0, sx: 0.9, sy: 1.3, sz: 8.0, tone: 0 }
];

// Ellipse paths: one frequency per comet gives a clean ellipse instead of a
// Lissajous knot. Radii now match the static-block cluster, and every ellipse
// plane also spins at a constant rate around the vertical (Y) axis.
var ORB_SPECS = [
    { color: 0xff2a24, rgb: [1.00, 0.16, 0.14], baseX:  0.0, baseY:  2.4, baseZ: 11.0, ax: 10.5, ay: 6.0, f: 0.38, phase: 0.2, planeF: 0.24, planePhase: 0.0 },
    { color: 0x3cff4a, rgb: [0.24, 1.00, 0.29], baseX:  0.0, baseY: -2.0, baseZ:  9.0, ax:  9.5, ay: 6.5, f: 0.42, phase: 1.7, planeF: 0.21, planePhase: 1.2 },
    { color: 0x8a3cff, rgb: [0.54, 0.24, 1.00], baseX:  0.0, baseY: -1.0, baseZ:  9.0, ax:  6.0, ay: 3.6, f: 0.34, phase: 3.0, planeF: 0.27, planePhase: 1.82 },
    { color: 0xff9a2e, rgb: [1.00, 0.60, 0.18], baseX:  0.0, baseY:  3.0, baseZ: 10.0, ax:  9.0, ay: 6.2, f: 0.45, phase: 4.4, planeF: 0.18, planePhase: 3.6 }
];

// Scene
function buildScene() {
    scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0x000000, 30, 80);
}

// Renderer
function buildRender() {
    renderer = new THREE.WebGLRenderer({canvas: PS2Boot._canvas, antialias: true});
    renderer.setClearColor("#000000");
    renderer.setSize(window.innerWidth, window.innerHeight);

    // canvas is provided by the theme, do not append a new one
}

// Camera
function buildCamera() {
    camera = new THREE.PerspectiveCamera(
        40,
        window.innerWidth / window.innerHeight,
        0.1,
        1000,
    );
    camera.position.z = 42;
    camera.rotation.z = -0.2;
    camera.layers.enable(0);
    camera.layers.enable(1);
    camera.layers.enable(2);

    window.addEventListener('resize', () => {
        renderer.setSize(window.innerWidth, window.innerHeight)
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        if (fogMaterial) {
            fogMaterial.uniforms.uResolution.value.set(window.innerWidth, window.innerHeight);
        }
    });
}

function makeGlassEnvTexture() {
    function face(kind) {
        var canvas = document.createElement('canvas');
        canvas.width = 128;
        canvas.height = 128;
        var ctx = canvas.getContext('2d');
        var grad = ctx.createLinearGradient(0, 0, 0, 128);

        if (kind === 'top') {
            grad.addColorStop(0, '#ffffff');
            grad.addColorStop(1, '#b9ccff');
        } else if (kind === 'bottom') {
            grad.addColorStop(0, '#152349');
            grad.addColorStop(1, '#01030b');
        } else {
            grad.addColorStop(0, '#dce8ff');
            grad.addColorStop(0.45, '#7d9cd8');
            grad.addColorStop(1, '#101c46');
        }

        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 128, 128);
        ctx.globalAlpha = 0.55;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(8, 18 + kind.length * 7, 84, 5);
        ctx.fillRect(38, 72, 72, 3);
        ctx.globalAlpha = 1;
        return canvas;
    }

    var faces = [
        face('right'), face('left'), face('top'),
        face('bottom'), face('front'), face('back')
    ];
    var texture = new THREE.CubeTexture(faces);
    texture.needsUpdate = true;
    return texture;
}

function makeBeveledBoxGeometry(size, bevel) {
    var half = size / 2 - bevel;
    var shape = new THREE.Shape();
    shape.moveTo(-half, -half);
    shape.lineTo( half, -half);
    shape.lineTo( half,  half);
    shape.lineTo(-half,  half);
    shape.lineTo(-half, -half);

    var geometry = new THREE.ExtrudeGeometry(shape, {
        depth: size - 2 * bevel,
        bevelEnabled: true,
        bevelThickness: bevel,
        bevelSize: bevel,
        bevelSegments: 2,
        steps: 1,
        curveSegments: 2
    });
    geometry.center();
    return geometry;
}

function makeGlowTexture() {
    var canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    var ctx = canvas.getContext('2d');
    var grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    // A flatter, more even falloff: soft and hazy rather than a hard bright
    // core, so wide trail blobs read as a diffuse glow instead of a thin line.
    grad.addColorStop(0.00, 'rgba(255,255,255,0.80)');
    grad.addColorStop(0.25, 'rgba(255,255,255,0.52)');
    grad.addColorStop(0.60, 'rgba(255,255,255,0.16)');
    grad.addColorStop(1.00, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(canvas);
}

// Central blue smoke, adapted from Shadertoy MdyGzR "Lights in Smoke".
// Only the blue light and three noise octaves are kept to stay cheap on the
// router GPU; the noise kernel itself is the original simplex implementation.
function makeFogMaterial(seed) {
    return new THREE.ShaderMaterial({
        uniforms: {
            uTime: { value: 2.0 },
            uFade: { value: 1 },
            uSeed: { value: seed || 0 },
            uResolution: { value: new THREE.Vector2(window.innerWidth, window.innerHeight) }
        },
        vertexShader: [
            "varying vec2 vUv;",
            "void main() {",
            "  vUv = uv;",
            "  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);",
            "}"
        ].join("\n"),
        fragmentShader: [
            "precision mediump float;",
            "uniform float uTime;",
            "uniform float uFade;",
            "uniform float uSeed;",
            "uniform vec2 uResolution;",
            "varying vec2 vUv;",
            "vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }",
            "vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }",
            "vec4 permute(vec4 x) { return mod289(((x * 34.0) + 1.0) * x); }",
            "vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }",
            "float snoise(vec3 v) {",
            "  const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);",
            "  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);",
            "  vec3 i = floor(v + dot(v, C.yyy));",
            "  vec3 x0 = v - i + dot(i, C.xxx);",
            "  vec3 g = step(x0.yzx, x0.xyz);",
            "  vec3 l = 1.0 - g;",
            "  vec3 i1 = min(g.xyz, l.zxy);",
            "  vec3 i2 = max(g.xyz, l.zxy);",
            "  vec3 x1 = x0 - i1 + C.xxx;",
            "  vec3 x2 = x0 - i2 + C.yyy;",
            "  vec3 x3 = x0 - D.yyy;",
            "  i = mod289(i);",
            "  vec4 p = permute(permute(permute(",
            "             i.z + vec4(0.0, i1.z, i2.z, 1.0))",
            "           + i.y + vec4(0.0, i1.y, i2.y, 1.0))",
            "           + i.x + vec4(0.0, i1.x, i2.x, 1.0));",
            "  float n_ = 0.142857142857;",
            "  vec3 ns = n_ * D.wyz - D.xzx;",
            "  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);",
            "  vec4 x_ = floor(j * ns.z);",
            "  vec4 y_ = floor(j - 7.0 * x_);",
            "  vec4 x = x_ * ns.x + ns.yyyy;",
            "  vec4 y = y_ * ns.x + ns.yyyy;",
            "  vec4 h = 1.0 - abs(x) - abs(y);",
            "  vec4 b0 = vec4(x.xy, y.xy);",
            "  vec4 b1 = vec4(x.zw, y.zw);",
            "  vec4 s0 = floor(b0) * 2.0 + 1.0;",
            "  vec4 s1 = floor(b1) * 2.0 + 1.0;",
            "  vec4 sh = -step(h, vec4(0.0));",
            "  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;",
            "  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;",
            "  vec3 p0 = vec3(a0.xy, h.x);",
            "  vec3 p1 = vec3(a0.zw, h.y);",
            "  vec3 p2 = vec3(a1.xy, h.z);",
            "  vec3 p3 = vec3(a1.zw, h.w);",
            "  vec4 norm = taylorInvSqrt(vec4(dot(p0,p0), dot(p1,p1), dot(p2,p2), dot(p3,p3)));",
            "  p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;",
            "  vec4 m = max(0.6 - vec4(dot(x0,x0), dot(x1,x1), dot(x2,x2), dot(x3,x3)), 0.0);",
            "  m = m * m;",
            "  return 42.0 * dot(m * m, vec4(dot(p0,x0), dot(p1,x1), dot(p2,x2), dot(p3,x3)));",
            "}",
            // Tunnel coordinates: 1/r is depth (large at the far centre, small
            // near the viewer). Subtracting time scrolls the filaments from
            // the far centre outward toward the eye, with no sideways drift.
            // Brightness no longer depends on a cycle phase, so it is steady.
            // Seamless infinite zoom, the standard "endless tunnel" trick:
            // each depth layer uses its integer layer index as the noise z,
            // and mix() hands over exactly to the next layer's start state.
            // s = 0.5^z shrinks the sampled coords, so filaments continuously
            // swell outward from the far centre toward the viewer (no sway).
            // Brightness is steady because no phase-dependent weight is used.
            "float wisp(vec3 q) {",
            "  vec2 w = vec2(",
            "    snoise(q * 1.1),",
            "    snoise(q * 1.1 + vec3(5.2, 1.3, 0.0))",
            "  );",
            "  q.xy += w * 0.35;",
            "  float sum = 0.0;",
            "  float amp = 0.55;",
            "  float freq = 1.0;",
            "  for (int i = 0; i < 4; i++) {",
            "    float fi = float(i);",
            "    sum += amp * snoise(q * freq + vec3(0.0, 0.0, fi * 3.1));",
            "    freq *= 2.0;",
            "    amp *= 0.50;",
            "  }",
            "  return sum;",
            "}",
            "float smoke(vec2 p) {",
            "  float t = uTime * 0.32;",
            "  float z = fract(t);",
            "  float n = floor(t);",
            "  float s = pow(0.5, z);",
            "  float a = wisp(vec3(p * 3.0 * s, n + uSeed));",
            "  float b = wisp(vec3(p * 3.0 * s * 2.0, n + uSeed + 1.0));",
            "  return mix(a, b, z) * 0.5 + 0.5;",
            "}",
            "void main() {",
            // UV-space coordinates: the wisp lives on real world-space
            // geometry, so it grows naturally as the camera pushes in. A
            // screen-space gl_FragCoord mask would stay the same size.
            "  vec2 p = (vUv - 0.5) * 2.0;",
            "  float r = length(p);",
            "  float mask = smoothstep(0.40, 0.04, r);",
            "  vec3 blue = vec3(0.0);",
            "  if (mask > 0.001) {",
            "    float s = clamp(smoke(p), 0.0, 1.0);",
            "    float fil = smoothstep(0.30, 0.60, s);",
            "    float density = mask * (0.16 + fil * 0.84);",
            "    blue = mix(vec3(0.030, 0.080, 0.280), vec3(0.140, 0.360, 1.000), fil) * density * 0.55;",
            "  }",
            "  gl_FragColor = vec4(blue * uFade, 1.0);",
            "}"
        ].join("\n"),
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        depthTest: false,
        side: THREE.DoubleSide
    });
}

// Opaque block material with a dark end: the local -Z end fades into black
// instead of ending with a hard visible edge.
function makeBlockMaterial(color) {
    return new THREE.ShaderMaterial({
        uniforms: {
            uColor: { value: new THREE.Color(color) }
        },
        vertexShader: [
            "varying vec3 vLocal;",
            "varying vec3 vNormal;",
            "void main() {",
            "  vLocal = position;",
            "  vNormal = normalize(normalMatrix * normal);",
            "  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);",
            "}"
        ].join("\n"),
        fragmentShader: [
            "precision mediump float;",
            "uniform vec3 uColor;",
            "varying vec3 vLocal;",
            "varying vec3 vNormal;",
            "void main() {",
            "  float edge = smoothstep(-0.5, 0.30, vLocal.z);",
            "  vec3 l = normalize(vec3(0.25, 0.6, 0.75));",
            "  float shade = 0.42 + 0.30 * max(dot(normalize(vNormal), l), 0.0);",
            "  gl_FragColor = vec4(uColor * shade * edge, 1.0);",
            "}"
        ].join("\n"),
        side: THREE.FrontSide
    });
}

// Create Scene Objects
function createSceneSubjects() {
    // Lighting
    var light = new THREE.PointLight(0x182dd9, 0.35, 1000);
    var spotlight = new THREE.SpotLight(0xb8befd, 0.5);
    var ambient = new THREE.AmbientLight(0x8a9bd8, 0.18);
    var glassSpotlight = new THREE.DirectionalLight(0xb5c1ec, 3.2, 1000);

    light.position.set(0, 0, -20);
    light.layers.set(0);

    spotlight.position.set(0, 0, 13);
    spotlight.layers.set(0);

    ambient.layers.set(0);

    glassSpotlight.position.z = 10;
    glassSpotlight.layers.set(1);

    // Central blue smoke on layer 0. Three large crossed quads in world
    // space give the filaments real depth and make them scale with the
    // camera push-in; each layer samples a different seed so they never
    // look like the same flat picture repeated.
    var smokeGeometry = new THREE.PlaneGeometry(40, 40);
    // Different depths and tilts give the layers real parallax: as the
    // camera pushes in they slide against each other instead of behaving
    // like one flat picture.
    var smokePlanes = [
        { y: 0.00, z: 0.00, depth: -17.5 },
        { y: 1.05, z: 0.32, depth: -16.0 },
        { y: -1.05, z: -0.32, depth: -14.5 }
    ];
    for (var si = 0; si < smokePlanes.length; si++) {
        var cfg = smokePlanes[si];
        var smoke = new THREE.Mesh(smokeGeometry, makeFogMaterial(si * 1.7));
        smoke.position.z = cfg.depth;
        smoke.rotation.set(0, cfg.y, cfg.z);
        smoke.layers.set(0);
        smoke.overdraw = true;
        scene.add(smoke);
        smokeMeshes.push(smoke);
        fogMaterial = smoke.material;
    }

    // Objects
    var geometry = new THREE.BoxGeometry(1, 1, 1);
    var sphereGeometry = new THREE.SphereGeometry(0.05, 12, 12);

    // Opaque cuboids, three brightness levels taken from the Sony reference.
    var staticMaterials = [
        makeBlockMaterial(0x5a657a),
        makeBlockMaterial(0x8290a8),
        makeBlockMaterial(0x333d52)
    ];

    for (var i = 0; i < STATIC_BLOCKS.length; i++) {
        var b = STATIC_BLOCKS[i];
        var mesh = new THREE.Mesh(geometry, staticMaterials[b.tone]);
        mesh.position.set(b.x, b.y, b.z);
        mesh.scale.set(b.sx, b.sy, b.sz * 3);
        mesh.layers.set(0);
        scene.add(mesh);
    }

    // Crystal-like glass cubes: transparent beveled boxes with cube-map
    // reflection/refraction and luminous edges, inspired by Shadertoy XXsXRl.
    var glassEnv = makeGlassEnvTexture();
    var glass = new THREE.MeshPhongMaterial({
        color: 0xa8bcdc,
        specular: 0xdfe9ff,
        shininess: 220,
        reflectivity: 1.0,
        refractionRatio: 0.86,
        combine: THREE.MixOperation,
        envMap: glassEnv,
        transparent: true,
        opacity: 0.50,
        depthWrite: false,
        side: THREE.DoubleSide
    });

    var beveledGeometry = makeBeveledBoxGeometry(1, 0.09);
    var edgeGeometry = new THREE.EdgesGeometry(geometry, 1);
    var edgeMaterial = new THREE.LineBasicMaterial({
        color: 0xb8cbe8,
        transparent: true,
        opacity: 0.22,
        blending: THREE.AdditiveBlending,
        depthWrite: false
    });

    function addGlassCube(x, y, z, rx, ry, rz) {
        var cube = new THREE.Mesh(beveledGeometry, glass);
        cube.position.set(x, y, z);
        cube.rotation.set(rx, ry, rz);
        cube.scale.set(0.82, 0.82, 0.82);
        cube.layers.set(1);

        var edges = new THREE.LineSegments(edgeGeometry, edgeMaterial);
        edges.layers.set(1);
        cube.add(edges);

        scene.add(cube);
        return cube;
    }

    floating1 = addGlassCube(-2, 1, 14, 0, 10, 10);
    floating2 = addGlassCube( 2, -2, 12, 0, 13, 15);
    floating3 = addGlassCube( 3, 2, 15, 15, 13, 0);

    // Four comets ported from the three-comet-trail snippet. Each comet owns
    // a fixed particle pool; one slot is recycled per frame and its brightness
    // fades to black with age. No TrailRenderer is used for the comets.
    glowTexture = makeGlowTexture();

    for (var k = 0; k < ORB_SPECS.length; k++) {
        var spec = ORB_SPECS[k];
        var core = new THREE.Mesh(sphereGeometry, new THREE.MeshBasicMaterial({
            color: spec.color,
            transparent: true,
            opacity: 0.60,
            blending: THREE.AdditiveBlending,
            depthWrite: false
        }));
        core.layers.set(2);

        function addGlow(scale, opacity) {
            var sprite = new THREE.Sprite(new THREE.SpriteMaterial({
                map: glowTexture,
                color: spec.color,
                transparent: true,
                opacity: opacity,
                blending: THREE.AdditiveBlending,
                depthWrite: false
            }));
            sprite.scale.set(scale, scale, 1);
            sprite.layers.set(2);
            core.add(sprite);
        }
        // Head is only slightly wider than the trail blobs; the big outer
        // halo is kept very faint so the whole comet reads as soft haze.
        addGlow(1.60, 0.24);
        addGlow(2.80, 0.035);
        scene.add(core);

        var positions = new Float32Array(COMET_TRAIL_LENGTH * 3);
        var ages = new Float32Array(COMET_TRAIL_LENGTH);
        ages.fill(1);
        var colors = new Float32Array(COMET_TRAIL_LENGTH * 3);

        var trailGeo = new THREE.BufferGeometry();
        trailGeo.addAttribute('position', new THREE.BufferAttribute(positions, 3));
        trailGeo.addAttribute('color', new THREE.BufferAttribute(colors, 3));
        // A soft radial texture plus additive blending turns every recycled
        // particle into a diffuse glow blob instead of a hard square dot.
        var trailMat = new THREE.PointsMaterial({
            size: COMET_POINT_SIZE,
            map: glowTexture,
            alphaTest: 0,
            vertexColors: true,
            transparent: true,
            opacity: 0.38,
            depthWrite: false,
            depthTest: false,
            blending: THREE.AdditiveBlending
        });
        var trailPoints = new THREE.Points(trailGeo, trailMat);
        trailPoints.layers.set(2);
        trailPoints.frustumCulled = false;
        scene.add(trailPoints);

        orbs.push({
            mesh: core,
            spec: spec,
            positions: positions,
            ages: ages,
            colors: colors,
            posAttr: trailGeo.attributes.position,
            colorAttr: trailGeo.attributes.color,
            writeIndex: 0
        });

        // Seed the pool with the arc the comet has already travelled before
        // frame one. Without this the first visible trail grows from nothing.
        for (var j = 0; j < COMET_TRAIL_LENGTH; j++) {
            var past = computeOrbPosition(spec, orbT - j * 0.018 * ORB_TIME_SCALE);
            positions[j * 3] = past.x;
            positions[j * 3 + 1] = past.y;
            positions[j * 3 + 2] = past.z;
            ages[j] = Math.min(1, j * COMET_FADE_SPEED);
            var seeded = 1 - ages[j];
            var seedBright = seeded * seeded * 0.70;
            colors[j * 3] = spec.rgb[0] * seedBright;
            colors[j * 3 + 1] = spec.rgb[1] * seedBright;
            colors[j * 3 + 2] = spec.rgb[2] * seedBright;
        }
        trailGeo.attributes.position.needsUpdate = true;
        trailGeo.attributes.color.needsUpdate = true;
    }

    scene.add(light);
    scene.add(spotlight);
    scene.add(ambient);
    scene.add(glassSpotlight);

    updateOrbs();
}

// Shared by the live update and the trail pre-seed: the same ellipse with a
// fast/slow half and a second plane slowly rotating around the vertical axis.
function computeOrbPosition(s, time) {
    var u = time * s.f + s.phase;
    var a = u + ORB_SPEED_WARP * Math.sin(u);
    var localX = Math.cos(a) * s.ax;
    var localY = Math.sin(a) * s.ay;
    var localZ = Math.sin(a * 0.5) * 0.6;
    var b = time * s.planeF + s.planePhase;
    var cb = Math.cos(b);
    var sb = Math.sin(b);
    return {
        x: s.baseX + localX * cb + localZ * sb,
        y: s.baseY + localY,
        z: s.baseZ - localX * sb + localZ * cb
    };
}

function updateOrbs() {
    for (var i = 0; i < orbs.length; i++) {
        var orb = orbs[i];
        var s = orb.spec;
        var p = orb.mesh.position;
        var pos = computeOrbPosition(s, orbT);
        p.x = pos.x;
        p.y = pos.y;
        p.z = pos.z;

        // Recycle exactly one particle slot per frame at the current position.
        var wi = orb.writeIndex;
        orb.positions[wi * 3] = p.x;
        orb.positions[wi * 3 + 1] = p.y;
        orb.positions[wi * 3 + 2] = p.z;
        orb.ages[wi] = 0;
        orb.writeIndex = (wi + 1) % COMET_TRAIL_LENGTH;

        // Age fades color smoothly to black: the quadratic curve keeps the
        // near-head particles bright and makes the far tail dissolve gently
        // instead of ending at a visible cutoff.
        for (var j = 0; j < COMET_TRAIL_LENGTH; j++) {
            orb.ages[j] = Math.min(1, orb.ages[j] + COMET_FADE_SPEED);
            var remaining = 1 - orb.ages[j];
            var brightness = remaining * remaining * 0.70;
            orb.colorAttr.setXYZ(j,
                s.rgb[0] * brightness,
                s.rgb[1] * brightness,
                s.rgb[2] * brightness);
        }
        orb.posAttr.needsUpdate = true;
        orb.colorAttr.needsUpdate = true;
    }
}

// Animate Objects. The sequence runs exactly once per page load; when the
// last tween ends the render loop is released so the login page stays quiet.
function animate() {
    this.tl = new TimelineMax({paused: false});
    this.tl.to(camera.rotation, 11, {z: 0.2, ease: Expo.ease});
    this.tl.to(camera.position, 11, {z: 34, ease: Expo.ease},'-=11');
    this.tl.to(camera.rotation, 2, {z: 2, ease: Expo.easeIn}, '-=6');
    this.tl.to(camera.position, 2, {z: -10, ease: Expo.easeIn}, '-=6');
    this.tl.to(this.tl, 4, {opacity: 0, ease: Expo.ease, onComplete: function () {
        PS2Boot._finished = true;
    }});
}

// Render
function render(ts) {
    if (PS2Boot._finished) return;
    PS2Boot._raf = requestAnimationFrame(render);

    // Fire once when the camera has pushed all the way in (scene now black).
    // The page layer uses this to start the model-reveal animation.
    if (!PS2Boot._cameraClosed && camera.position.z <= -9.5) {
        PS2Boot._cameraClosed = true;
        if (PS2Boot._options.onCameraClose) PS2Boot._options.onCameraClose();
    }
    if (PS2Boot._options.onFrame) {
        // rAF passes a performance.now()-based timestamp; use the same clock
        // for the first call so the elapsed time never jumps backwards.
        var now = (typeof ts === "number") ? ts : performance.now();
        if (PS2Boot._t0 === null) PS2Boot._t0 = now;
        PS2Boot._options.onFrame((now - PS2Boot._t0) / 1000);
    }

    t += 0.018;
    orbT += 0.018 * ORB_TIME_SCALE;
    updateOrbs();
    if (fogMaterial) {
        // The smoke is a still frame: uTime stays fixed so the shader layers
        // do not scroll. Only the camera-driven fade below changes its opacity;
        // the smoke belongs to the opening wide shot and then disappears.
        var z = camera.position.z;
        var fade = (z - 18.0) / (34.0 - 18.0);
        fade = Math.max(0, Math.min(1, fade));
        fade = fade * fade * (3 - 2 * fade);
        // Latch the fade: once the camera has pushed past the object set the
        // smoke stays hidden for the rest of this single playback. This avoids
        // a flash if the overlapping GSAP tweens momentarily pull z back out.
        if (fade < fogFade) fogFade = fade;
        for (var si = 0; si < smokeMeshes.length; si++) {
            smokeMeshes[si].material.uniforms.uFade.value = fogFade;
            smokeMeshes[si].visible = fogFade > 0.002;
        }
    }

    floating1.rotation.x += 0.005;
    floating1.rotation.z += 0.005;
    floating2.rotation.x += 0.005;
    floating2.rotation.z += 0.005;
    floating3.rotation.x += 0.005;
    floating3.rotation.z -= 0.005;

    // for multiple layers
    renderer.autoClear = true;

    camera.layers.set(0); // << == switch camera between layers
    renderer.render(scene, camera);

    renderer.autoClear = false; // don't remove previous layer results

    camera.layers.set(1); // << == switch camera between layers
    renderer.render(scene, camera);

    camera.layers.set(2); // << == switch camera between layers
    renderer.render(scene, camera);
}

// Run
function run() {
    buildScene();
    buildRender();
    buildCamera();
    createSceneSubjects();
    animate();
    render();
}


global.PS2Boot = {
    // Read-only timing probe for tuning the comet pace in a real browser.
    _debug: function () {
        return { t: t, orbT: orbT, scale: ORB_TIME_SCALE };
    },
    _canvas: null,
    _options: {},
    _t0: null,
    _raf: null,
    _started: false,
    _finished: false,
    _cameraClosed: false,
    start: function (canvas, options) {
        if (this._started) return null;
        this._canvas = canvas;
        this._options = options || {};
        this._t0 = null;
        this._started = true;
        this._finished = false;
        this._cameraClosed = false;
        try {
            run();
        } catch (e) {
            if (this._options.onError) this._options.onError(String(e && e.message || e));
            throw e;
        }
        return {
            stop: function () {
                if (PS2Boot._raf !== null) global.cancelAnimationFrame(PS2Boot._raf);
            }
        };
    }
};
})(window);
