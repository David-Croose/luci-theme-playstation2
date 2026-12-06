(function() {
	function loadScript(src, callback) {
		var script = document.createElement('script');
		script.src = src;
		script.onload = callback;
		script.onerror = function() { console.error('Failed to load:', src); };
		document.head.appendChild(script);
	}

	if (typeof THREE === 'undefined') {
		loadScript('https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.min.js', initClock);
	} else {
		initClock();
	}

	// Crystal environment map shared by every cylinder so highlights read as
	// one coherent glass surface. Bright top, dark bottom, blue-white sides
	// with specular streaks that become travelling glints as the dial turns.
	function makeCrystalEnvTexture() {
		function face(kind) {
			var canvas = document.createElement('canvas');
			canvas.width = 64;
			canvas.height = 64;
			var ctx = canvas.getContext('2d');
			var grad = ctx.createLinearGradient(0, 0, 0, 64);

			if (kind === 'top') {
				grad.addColorStop(0, '#ffffff');
				grad.addColorStop(1, '#cfe0ff');
			} else if (kind === 'bottom') {
				grad.addColorStop(0, '#1b2c58');
				grad.addColorStop(1, '#02040e');
			} else {
				grad.addColorStop(0, '#eaf2ff');
				grad.addColorStop(0.45, '#8fb4f0');
				grad.addColorStop(1, '#142552');
			}
			ctx.fillStyle = grad;
			ctx.fillRect(0, 0, 64, 64);
			ctx.globalAlpha = 0.75;
			ctx.fillStyle = '#ffffff';
			ctx.save();
			ctx.translate(32, 32);
			ctx.rotate(-0.5);
			ctx.fillRect(-35, -15, 75, 4);
			ctx.fillRect(-35, -7, 75, 2);
			ctx.restore();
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

	function initClock() {
		var IS_MOBILE = window.innerWidth <= 640 ||
			/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
		var container = document.createElement('div');
		container.id = 'clock-background';
		// Larger than the viewport so the dial bleeds past every edge. Keep
		// the CSS blur light: the board is slow enough without a big filter.
		container.style.cssText = 'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);width:132vmin;height:132vmin;z-index:-1;pointer-events:none;opacity:0.9;filter:blur(' + (IS_MOBILE ? '1px' : '1.6px') + ');';
		document.body.appendChild(container);

		var scene = new THREE.Scene();
		scene.background = null;

		var size = Math.min(window.innerWidth, window.innerHeight) * 1.32;
		var camera = new THREE.PerspectiveCamera(50, size / size, 0.5, 60);
		// Original PS2 dial: the cylinders form a vertical disc in the YZ
		// plane and the camera looks at it from the side, so rods sweep
		// towards and away from the viewer instead of lying flat on screen.
		camera.position.set(5.0, 3.4, 7.6);
		camera.lookAt(0, 0, 0);

		// Render at 70% resolution and let CSS scale up: the dial is behind
		// a blur and a glass panel, so the saved fragment work is free.
		var RENDER_SCALE = IS_MOBILE ? 0.5 : 0.7;
		var renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
		renderer.setSize(size * RENDER_SCALE, size * RENDER_SCALE, false);
		renderer.setPixelRatio(1);
		renderer.domElement.style.width = size + 'px';
		renderer.domElement.style.height = size + 'px';
		container.appendChild(renderer.domElement);

		// Keep the neutral lights low so the coloured raking light dominates
		// the specular highlights instead of being washed out by white.
		var ambientLight = new THREE.AmbientLight(0x445070, 0.18);
		scene.add(ambientLight);
		scene.add(new THREE.HemisphereLight(0x8098cc, 0x0a0a1a, 0.18));

		var keyLight = new THREE.DirectionalLight(0x9fb4e0, 0.25);
		keyLight.position.set(6, 8, 8);
		scene.add(keyLight);

		var fillLight = new THREE.DirectionalLight(0x9fb4e0, 0.3);
		fillLight.position.set(-7, -4, 5);
		if (!IS_MOBILE) scene.add(fillLight);

		// One raking light sweeps between purple and orange. Its specular
		// highlight is what makes a facet burst into colour as it turns.
		var tintLight = new THREE.DirectionalLight(0x8a3cff, IS_MOBILE ? 6.0 : 7.0);
		tintLight.position.set(-4, 3, 6);
		scene.add(tintLight);
		var PURPLE = new THREE.Color(0x7a00ff);
		var ORANGE = new THREE.Color(0xff4800);

		var crystalEnv = makeCrystalEnvTexture();

		function createCrystalMaterial(index) {
			// Three cylinders are polished to a near-white flare so they read
			// as distinct sparkles against the softer blue glass ones.
			var sparkle = (index === 0 || index === 5 || index === 9);
			return new THREE.MeshPhongMaterial({
				// Near-white base keeps both purple and red light visible;
				// a blue base would multiply the red light into darkness.
				color: sparkle ? 0xd0d4e0 : 0x9ca4bc,
				specular: 0xffffff,
				shininess: sparkle ? 700 : 420,
				// A cube map at full reflectivity replaces the lit colour,
				// hiding the coloured light. Keep it as a subtle glaze only.
				reflectivity: sparkle ? 0.35 : 0.2,
				refractionRatio: 0.86,
				combine: THREE.MixOperation,
				flatShading: true,
				envMap: crystalEnv,
				emissive: new THREE.Color(sparkle ? 0x251040 : 0x060414),
				emissiveIntensity: sparkle ? 0.8 : 0.2,
				transparent: true,
				opacity: sparkle ? 0.92 : 0.46,
				depthWrite: false,
				side: THREE.DoubleSide
			});
		}

		var mainGroup = new THREE.Group();
		scene.add(mainGroup);

		var TABLE_RADIUS = 3.6;
		var CYLINDER_HEIGHT = 2.5;
		var CYLINDER_RADIUS = 0.44;
		// Regular hexagonal prisms: six radial segments and flat shading
		// keep the facets crisp instead of looking like round tubes.
		var CYLINDER_SEGMENTS = 6;
		var INNER_CYLINDER_RADIUS = 0.24;
		var glowingMaterials = [];

		for (var i = 0; i < 12; i++) {
			var angle = (i / 12) * Math.PI * 2;

			// Lollipop: a flat round candy skewered by a vertical stick.
			// The candy is the disc of rods in the YZ plane; the stick is the
			// Y axis lying IN that plane. Rolling the stick spins the candy
			// end-over-end, never side-on like a windmill.
			var x = 0;
			var y = Math.cos(angle) * TABLE_RADIUS;
			var z = Math.sin(angle) * TABLE_RADIUS;

			var cylinderGroup = new THREE.Group();
			cylinderGroup.position.set(x, y, z);

			var outerCylinderGeom = new THREE.CylinderGeometry(
				CYLINDER_RADIUS,
				CYLINDER_RADIUS,
				CYLINDER_HEIGHT,
				CYLINDER_SEGMENTS
			);
			var outerMaterial = createCrystalMaterial(i);
			var outerCylinder = new THREE.Mesh(outerCylinderGeom, outerMaterial);
			cylinderGroup.add(outerCylinder);
			glowingMaterials.push(outerMaterial);

			var innerCylinderGeom = new THREE.CylinderGeometry(
				INNER_CYLINDER_RADIUS,
				INNER_CYLINDER_RADIUS,
				CYLINDER_HEIGHT * 0.9,
				CYLINDER_SEGMENTS
			);
			var innerMaterial = new THREE.MeshBasicMaterial({
				color: new THREE.Color('#8fc0ff'),
				transparent: true,
				opacity: 0.35,
				blending: THREE.AdditiveBlending,
				depthWrite: false
			});
			var innerCylinder = new THREE.Mesh(innerCylinderGeom, innerMaterial);
			if (!IS_MOBILE) cylinderGroup.add(innerCylinder);

			var radialDirection = new THREE.Vector3(x, y, z).normalize();
			var quaternion = new THREE.Quaternion();
			quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), radialDirection);
			cylinderGroup.quaternion.copy(quaternion);

			mainGroup.add(cylinderGroup);
		}

		function updateSize() {
			size = Math.min(window.innerWidth, window.innerHeight) * 1.32;
			renderer.setSize(size * RENDER_SCALE, size * RENDER_SCALE, false);
			renderer.domElement.style.width = size + 'px';
			renderer.domElement.style.height = size + 'px';
			camera.aspect = size / size;
			camera.updateProjectionMatrix();
		}

		window.addEventListener('resize', updateSize);

		var lastFrame = 0;
		var lastPulse = 0;
		var hidden = document.hidden;
		document.addEventListener('visibilitychange', function() {
			hidden = document.hidden;
		});

		// Only phones pause while the user is touching or scrolling: WebGL
		// work is skipped until 3 quiet seconds pass, then rotation resumes
		// from the frozen angle instead of jumping to wall-clock time.
		// Desktops keep rolling continuously regardless of input.
		var IDLE_DELAY_MS = 3000;
		var lastInteraction = (typeof performance !== 'undefined' && performance.now)
			? performance.now() : Date.now();
		var rotation = 0;
		var lastTick = 0;
		function noteActivity() {
			lastInteraction = (typeof performance !== 'undefined' && performance.now)
				? performance.now() : Date.now();
		}
		var activityEvents = [
			'pointerdown', 'pointermove', 'pointerup', 'touchstart',
			'touchmove', 'touchend', 'wheel', 'scroll', 'keydown', 'click'
		];
		if (IS_MOBILE) {
			for (var e = 0; e < activityEvents.length; e++) {
				window.addEventListener(activityEvents[e], noteActivity, { passive: true });
			}
		}

		// Paint one static frame so the dial is visible during the idle wait.
		renderer.render(scene, camera);

		function animate(timestamp) {
			requestAnimationFrame(animate);
			if (hidden || (IS_MOBILE && timestamp - lastInteraction < IDLE_DELAY_MS)) {
				lastTick = timestamp;
				return;
			}
			if (timestamp - lastFrame < (IS_MOBILE ? 100 : 32)) {
				return;
			}
			lastFrame = timestamp;
			if (!lastTick) lastTick = timestamp;
			var delta = Math.min((timestamp - lastTick) / 1000, 0.1);
			lastTick = timestamp;

			var elapsed = timestamp * 0.001;

			// Very slow rolling: the stick is turned between two hands, so
			// the candy rotates about the vertical Y axis without distracting.
			rotation += delta * 0.018;
			mainGroup.rotation.y = rotation;
			mainGroup.rotation.x = 0;
			mainGroup.rotation.z = 0;

			// Purple/orange crossfade on the raking light: about 6s per full
			// cycle, so the colour flips roughly every 3s.
			var tintPhase = 0.5 + 0.5 * Math.sin(elapsed * 1.05);
			tintLight.color.copy(PURPLE).lerp(ORANGE, tintPhase);
			// Let the specular tint follow the lamp so highlights stay saturated
			// instead of washing out to white under the strong coloured light.
			for (var mi = 0; mi < glowingMaterials.length; mi++) {
				glowingMaterials[mi].specular.copy(tintLight.color);
			}

			// The glow pulse only needs ten updates a second.
			if (!IS_MOBILE && timestamp - lastPulse > 100) {
				lastPulse = timestamp;
				for (var i = 0; i < glowingMaterials.length; i++) {
					var sparkle = (i === 0 || i === 5 || i === 9);
					var base = sparkle ? 1.2 : 0.35;
					var amp = sparkle ? 0.4 : 0.08;
					glowingMaterials[i].emissiveIntensity =
						base + amp * Math.sin(elapsed * (sparkle ? 1.1 : 0.5) + i * 0.7);
				}
			}

			renderer.render(scene, camera);
		}

		requestAnimationFrame(animate);
	}
})();
