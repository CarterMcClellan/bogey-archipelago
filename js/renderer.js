const Renderer3D = {
    scene: null,
    camera: null,
    renderer: null,
    sun: null,

    // Meshes
    ballMesh: null,
    ballShadow: null,
    flagGroups: [],
    obstacleMeshes: [],
    teeMesh: null,
    courseGroup: null,
    terrainMesh: null,

    // Heightmap data (for ball Y lookup)
    heightData: null,  // Float32Array
    heightW: 0,
    heightH: 0,

    // Aim visualization
    aimDots: [],
    aimRing: null,
    AIM_DOT_COUNT: 30,

    // Camera state
    camPos: null,
    camLookAt: null,
    camZoom: 1.0,   // 1.0 = default, <1 = closer, >1 = farther
    camAngle: 0,    // horizontal orbit angle in radians (0 = behind ball)

    // Terrain resolution
    TERRAIN_SEGS_X: 720,
    TERRAIN_SEGS_Z: 480,

    init() {
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(C.SKY_COLOR);
        this.scene.fog = new THREE.Fog(C.SKY_COLOR, C.FOG_NEAR, C.FOG_FAR);

        this.camera = new THREE.PerspectiveCamera(
            50, window.innerWidth / window.innerHeight, 1, 3000
        );
        this.camPos = new THREE.Vector3(0, C.CAM_OVERVIEW_HEIGHT, C.CAM_OVERVIEW_DIST);
        this.camLookAt = new THREE.Vector3(0, 0, 0);
        this.camera.position.copy(this.camPos);
        this.camera.lookAt(this.camLookAt);

        this.renderer = new THREE.WebGLRenderer({ antialias: true });
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        document.getElementById('game-container').prepend(this.renderer.domElement);

        const ambient = new THREE.AmbientLight(0xffffff, 0.75);
        this.scene.add(ambient);

        this.sun = new THREE.DirectionalLight(0xfff8f0, 1.1);
        this.sun.position.set(300, 500, -250);
        this.sun.castShadow = true;
        this.sun.shadow.mapSize.width = 2048;
        this.sun.shadow.mapSize.height = 2048;
        this.sun.shadow.camera.near = 1;
        this.sun.shadow.camera.far = 1500;
        this.sun.shadow.camera.left = -700;
        this.sun.shadow.camera.right = 700;
        this.sun.shadow.camera.top = 500;
        this.sun.shadow.camera.bottom = -500;
        this.scene.add(this.sun);

        const hemi = new THREE.HemisphereLight(0x87ceeb, 0x5da050, 0.45);
        this.scene.add(hemi);

        this._createBall();
        this._createAimDots();

        window.addEventListener('resize', () => {
            this.camera.aspect = window.innerWidth / window.innerHeight;
            this.camera.updateProjectionMatrix();
            this.renderer.setSize(window.innerWidth, window.innerHeight);
        });

        // Scroll wheel zoom
        this.renderer.domElement.addEventListener('wheel', (e) => {
            e.preventDefault();
            this.camZoom = Math.max(0.5, Math.min(2.0, this.camZoom + e.deltaY * 0.001));
        }, { passive: false });

        // Right-click drag to orbit camera
        let rightDragging = false;
        let lastRightX = 0;
        this.renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());
        this.renderer.domElement.addEventListener('mousedown', (e) => {
            if (e.button === 2) {
                rightDragging = true;
                lastRightX = e.clientX;
            }
        });
        window.addEventListener('mousemove', (e) => {
            if (rightDragging) {
                const dx = e.clientX - lastRightX;
                this.camAngle -= dx * 0.005;
                lastRightX = e.clientX;
            }
        });
        window.addEventListener('mouseup', (e) => {
            if (e.button === 2) rightDragging = false;
        });

        // Arrow keys to orbit
        window.addEventListener('keydown', (e) => {
            if (e.key === 'ArrowLeft') this.camAngle += 0.05;
            else if (e.key === 'ArrowRight') this.camAngle -= 0.05;
        });
    },

    g2w(gx, gy) {
        return new THREE.Vector3(gx - C.WIDTH / 2, 0, gy - C.HEIGHT / 2);
    },

    worldToScreen(worldPos) {
        const v = worldPos.clone().project(this.camera);
        const canvas = this.renderer.domElement;
        return {
            x: (v.x + 1) * canvas.clientWidth / 2,
            y: (-v.y + 1) * canvas.clientHeight / 2,
        };
    },

    // ══════════════════════════════════════════════
    //  TERRAIN — terraced island with cliff faces
    // ══════════════════════════════════════════════

    _buildTerrain(course) {
        const segsX = this.TERRAIN_SEGS_X;
        const segsZ = this.TERRAIN_SEGS_Z;
        const W = C.WIDTH;
        const H = C.HEIGHT;
        const hw = segsX + 1;
        const hh = segsZ + 1;
        this.heightW = hw;
        this.heightH = hh;
        this.heightData = new Float32Array(hw * hh);
        const colors = new Float32Array(hw * hh * 3);

        // ── Color palette ──
        const grassR = 0x55 / 255, grassG = 0x9e / 255, grassB = 0x48 / 255;
        const grassDR = 0x48 / 255, grassDG = 0x8a / 255, grassDB = 0x3c / 255;
        const ridgeR = 0x5c / 255, ridgeG = 0xa5 / 255, ridgeB = 0x4c / 255;
        const ridgeDR = 0x4f / 255, ridgeDG = 0x95 / 255, ridgeDB = 0x42 / 255;
        const greenR = 0x72 / 255, greenG = 0xbe / 255, greenB = 0x58 / 255;
        const dirtR = 0x7a / 255, dirtG = 0x5c / 255, dirtB = 0x38 / 255;
        const sandR = 0xe8 / 255, sandG = 0xc8 / 255, sandB = 0x40 / 255;
        const holeR = 0.05, holeG = 0.05, holeB = 0.05;
        const waterBedR = 0x12 / 255, waterBedG = 0x30 / 255, waterBedB = 0x48 / 255;

        // ── Height levels ──
        const WATER_LEVEL = -5;
        const BASE_LEVEL = 0;
        const RIDGE_LOW = 14;
        const RIDGE_HIGH = 22;
        const CORRIDOR_HEIGHT = 7;

        // ── Gather influence points for organic island shape ──
        // Use deterministic RNG based on course layout for varied shapes
        const shapeRng = new SeededRandom(
            Math.floor(course.tee.x * 7 + course.tee.y * 13 + course.holes.length * 31)
        );

        const anchors = [];
        anchors.push({ x: course.tee.x, y: course.tee.y, r: 100 + shapeRng.range(0, 60) });
        for (const h of course.holes) {
            anchors.push({ x: h.x, y: h.y, r: 110 + shapeRng.range(0, 80) });
        }
        for (const o of course.obstacles) {
            anchors.push({ x: o.x, y: o.y, r: 50 + shapeRng.range(0, 70) });
        }

        // Add random peninsulas/land blobs for varied coastline
        const numExtras = shapeRng.int(2, 5);
        for (let i = 0; i < numExtras; i++) {
            // Pick a random existing anchor and extend from it
            const base = anchors[shapeRng.int(0, anchors.length - 1)];
            const angle = shapeRng.range(0, Math.PI * 2);
            const dist = shapeRng.range(60, 160);
            const ex = Math.max(80, Math.min(W - 80, base.x + Math.cos(angle) * dist));
            const ey = Math.max(80, Math.min(H - 80, base.y + Math.sin(angle) * dist));
            anchors.push({ x: ex, y: ey, r: 60 + shapeRng.range(0, 80) });
        }

        // Pre-compute noise offsets for coastline perturbation
        const noiseAnchors = [];
        for (let i = 0; i < 8; i++) {
            noiseAnchors.push({
                x: shapeRng.range(0, W),
                y: shapeRng.range(0, H),
                amp: shapeRng.range(0.03, 0.08),
                freq: shapeRng.range(80, 200),
            });
        }

        // ── Step 1: Island vs water (metaball influence field) ──
        for (let iz = 0; iz < hh; iz++) {
            for (let ix = 0; ix < hw; ix++) {
                const gx = (ix / (hw - 1)) * W;
                const gy = (iz / (hh - 1)) * H;
                const idx = iz * hw + ix;
                const ci = idx * 3;

                let influence = 0;
                for (const a of anchors) {
                    const dx = gx - a.x;
                    const dy = gy - a.y;
                    const dist = Math.sqrt(dx * dx + dy * dy);
                    const t = Math.max(0, 1 - dist / a.r);
                    influence += t * t;
                }

                // Center connectivity bias (reduced, varied)
                const cdx = gx - W / 2, cdy = gy - H / 2;
                const centerDist = Math.sqrt(cdx * cdx + cdy * cdy);
                influence += Math.max(0, 1 - centerDist / 400) * 0.15;

                // Add noise perturbation for jagged coastline
                for (const na of noiseAnchors) {
                    const ndx = gx - na.x;
                    const ndy = gy - na.y;
                    const nd = Math.sqrt(ndx * ndx + ndy * ndy);
                    influence += Math.sin(nd / na.freq * Math.PI * 2) * na.amp * Math.max(0, 1 - nd / 400);
                }

                if (influence > 0.22) {
                    // On the island
                    this.heightData[idx] = BASE_LEVEL;
                    const stripe = Math.floor(gx / 70) % 2 === 0;
                    colors[ci] = stripe ? grassR : grassDR;
                    colors[ci + 1] = stripe ? grassG : grassDG;
                    colors[ci + 2] = stripe ? grassB : grassDB;
                } else if (influence > 0.05) {
                    // Island cliff edge — cosine curve for smooth transition
                    const t = (influence - 0.05) / 0.17;
                    const st = t * t * (3 - 2 * t);
                    this.heightData[idx] = WATER_LEVEL + (BASE_LEVEL - WATER_LEVEL) * st;
                    colors[ci] = dirtR;
                    colors[ci + 1] = dirtG;
                    colors[ci + 2] = dirtB;
                } else {
                    // Water
                    this.heightData[idx] = WATER_LEVEL;
                    colors[ci] = waterBedR;
                    colors[ci + 1] = waterBedG;
                    colors[ci + 2] = waterBedB;
                }
            }
        }

        // ── Step 2: Elevated platforms around each hole ──
        for (const hole of course.holes) {
            const holeHash = ((hole.x * 7 + hole.y * 13) % 1000) / 1000;
            const rH = RIDGE_LOW + holeHash * (RIDGE_HIGH - RIDGE_LOW);
            const rR = 50 + holeHash * 40;
            this._applyPlatform(hole.x, hole.y, rR, rH, 25,
                hw, hh, W, H, colors, ridgeR, ridgeG, ridgeB, ridgeDR, ridgeDG, ridgeDB);
        }

        // ── Step 3: Tee platform ──
        this._applyPlatform(course.tee.x, course.tee.y, 45, RIDGE_LOW * 0.6, 25,
            hw, hh, W, H, colors, ridgeR, ridgeG, ridgeB, ridgeDR, ridgeDG, ridgeDB);

        // ── Step 4: Connecting corridors (MST of holes + tee) ──
        const allPts = [{ x: course.tee.x, y: course.tee.y }];
        for (const h of course.holes) allPts.push({ x: h.x, y: h.y });
        const connected = [0];
        const unconnected = [];
        for (let i = 1; i < allPts.length; i++) unconnected.push(i);

        while (unconnected.length > 0) {
            let bestDist = Infinity, bestU = -1, bestC = -1;
            for (const u of unconnected) {
                for (const c of connected) {
                    const dx = allPts[u].x - allPts[c].x;
                    const dy = allPts[u].y - allPts[c].y;
                    const d = Math.sqrt(dx * dx + dy * dy);
                    if (d < bestDist) { bestDist = d; bestU = u; bestC = c; }
                }
            }
            if (bestU >= 0) {
                this._applyRidgeCorridor(
                    allPts[bestC].x, allPts[bestC].y,
                    allPts[bestU].x, allPts[bestU].y,
                    22, CORRIDOR_HEIGHT, 25,
                    hw, hh, W, H, colors, grassR, grassG, grassB, grassDR, grassDG, grassDB
                );
                connected.push(bestU);
                unconnected.splice(unconnected.indexOf(bestU), 1);
            } else {
                break;
            }
        }

        // ── Step 5a: Water obstacles — carve terrain down to water level (inlets) ──
        for (const obs of course.obstacles) {
            if (obs.type === ObstacleType.WATER) {
                this._applyWaterInlet(obs.x, obs.y, obs.radius,
                    hw, hh, W, H, colors, waterBedR, waterBedG, waterBedB, WATER_LEVEL);
            }
        }

        // ── Step 5b: Sand bunkers (bowl depressions) ──
        for (const obs of course.obstacles) {
            if (obs.type === ObstacleType.SAND) {
                this._applyBunker(obs.x, obs.y, obs.radius, C.BUNKER_DEPTH,
                    hw, hh, W, H, colors, sandR, sandG, sandB);
            }
        }

        // ── Step 6: Hole cups (shallow depression + dark color) ──
        for (const hole of course.holes) {
            this._applyHoleCut(hole.x, hole.y, C.HOLE_RADIUS, 2,
                hw, hh, W, H, colors, holeR, holeG, holeB);
        }

        // ── Step 7: Putting green color (lighter green circle) ──
        for (const hole of course.holes) {
            this._applyGreenColor(hole.x, hole.y, 35,
                hw, hh, W, H, colors, greenR, greenG, greenB);
        }

        // ── Step 8: Cliff coloring pass (brown steep faces) ──
        this._applyCliffColors(hw, hh, colors, dirtR, dirtG, dirtB);

        // ── Create geometry ──
        const geo = new THREE.PlaneGeometry(W, H, segsX, segsZ);
        geo.rotateX(-Math.PI / 2);

        const posAttr = geo.attributes.position;
        for (let i = 0; i < posAttr.count; i++) {
            posAttr.setY(i, this.heightData[i]);
        }

        geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        geo.computeVertexNormals();

        const mat = new THREE.MeshLambertMaterial({ vertexColors: true });

        if (this.terrainMesh) {
            this.scene.remove(this.terrainMesh);
        }
        this.terrainMesh = new THREE.Mesh(geo, mat);
        this.terrainMesh.receiveShadow = true;
        this.scene.add(this.terrainMesh);
    },

    // ── Flat-topped platform with steep cliff edges ──
    _applyPlatform(cx, cy, radius, height, edgeWidth, hw, hh, W, H, colors, cr1, cg1, cb1, cr2, cg2, cb2) {
        const outer = radius + edgeWidth;
        const minIX = Math.max(0, Math.floor(((cx - outer) / W) * (hw - 1)) - 1);
        const maxIX = Math.min(hw - 1, Math.ceil(((cx + outer) / W) * (hw - 1)) + 1);
        const minIZ = Math.max(0, Math.floor(((cy - outer) / H) * (hh - 1)) - 1);
        const maxIZ = Math.min(hh - 1, Math.ceil(((cy + outer) / H) * (hh - 1)) + 1);

        for (let iz = minIZ; iz <= maxIZ; iz++) {
            for (let ix = minIX; ix <= maxIX; ix++) {
                const gx = (ix / (hw - 1)) * W;
                const gy = (iz / (hh - 1)) * H;
                const dx = gx - cx;
                const dy = gy - cy;
                const dist = Math.sqrt(dx * dx + dy * dy);
                const idx = iz * hw + ix;

                // Skip water-level vertices
                if (this.heightData[idx] < -3) continue;

                if (dist < radius) {
                    // Flat top
                    this.heightData[idx] = Math.max(this.heightData[idx], height);
                    const stripe = Math.floor(gx / 70) % 2 === 0;
                    const ci = idx * 3;
                    colors[ci] = stripe ? cr1 : cr2;
                    colors[ci + 1] = stripe ? cg1 : cg2;
                    colors[ci + 2] = stripe ? cb1 : cb2;
                } else if (dist < outer) {
                    // Smooth cliff edge (cosine-squared falloff for even height distribution)
                    const t = (dist - radius) / edgeWidth;
                    const cos_t = Math.cos(t * Math.PI * 0.5);
                    const h = height * cos_t * cos_t;
                    this.heightData[idx] = Math.max(this.heightData[idx], h);
                }
            }
        }
    },

    // ── Elevated corridor connecting two points ──
    _applyRidgeCorridor(x1, y1, x2, y2, halfWidth, height, edgeWidth, hw, hh, W, H, colors, cr1, cg1, cb1, cr2, cg2, cb2) {
        const ddx = x2 - x1, ddy = y2 - y1;
        const len = Math.sqrt(ddx * ddx + ddy * ddy);
        if (len < 1) return;

        const margin = halfWidth + edgeWidth;
        const minGX = Math.min(x1, x2) - margin;
        const maxGX = Math.max(x1, x2) + margin;
        const minGY = Math.min(y1, y2) - margin;
        const maxGY = Math.max(y1, y2) + margin;

        const minIX = Math.max(0, Math.floor((minGX / W) * (hw - 1)) - 1);
        const maxIX = Math.min(hw - 1, Math.ceil((maxGX / W) * (hw - 1)) + 1);
        const minIZ = Math.max(0, Math.floor((minGY / H) * (hh - 1)) - 1);
        const maxIZ = Math.min(hh - 1, Math.ceil((maxGY / H) * (hh - 1)) + 1);

        for (let iz = minIZ; iz <= maxIZ; iz++) {
            for (let ix = minIX; ix <= maxIX; ix++) {
                const gx = (ix / (hw - 1)) * W;
                const gy = (iz / (hh - 1)) * H;
                const idx = iz * hw + ix;

                if (this.heightData[idx] < -3) continue; // skip water

                // Distance to line segment
                const px = gx - x1, py = gy - y1;
                let t = (px * ddx + py * ddy) / (len * len);
                t = Math.max(0, Math.min(1, t));
                const closestX = x1 + t * ddx;
                const closestY = y1 + t * ddy;
                const segDist = Math.sqrt((gx - closestX) * (gx - closestX) + (gy - closestY) * (gy - closestY));

                if (segDist < halfWidth) {
                    this.heightData[idx] = Math.max(this.heightData[idx], height);
                    const stripe = Math.floor(gx / 70) % 2 === 0;
                    const ci = idx * 3;
                    colors[ci] = stripe ? cr1 : cr2;
                    colors[ci + 1] = stripe ? cg1 : cg2;
                    colors[ci + 2] = stripe ? cb1 : cb2;
                } else if (segDist < halfWidth + edgeWidth) {
                    const et = (segDist - halfWidth) / edgeWidth;
                    const cos_et = Math.cos(et * Math.PI * 0.5);
                    const h = height * cos_et * cos_et;
                    this.heightData[idx] = Math.max(this.heightData[idx], h);
                }
            }
        }
    },

    // ── Shallow cup depression for hole ──
    _applyHoleCut(cx, cy, radius, depth, hw, hh, W, H, colors, cr, cg, cb) {
        const cupRadius = radius * 1.5;
        const minIX = Math.max(0, Math.floor(((cx - cupRadius) / W) * (hw - 1)) - 1);
        const maxIX = Math.min(hw - 1, Math.ceil(((cx + cupRadius) / W) * (hw - 1)) + 1);
        const minIZ = Math.max(0, Math.floor(((cy - cupRadius) / H) * (hh - 1)) - 1);
        const maxIZ = Math.min(hh - 1, Math.ceil(((cy + cupRadius) / H) * (hh - 1)) + 1);

        for (let iz = minIZ; iz <= maxIZ; iz++) {
            for (let ix = minIX; ix <= maxIX; ix++) {
                const gx = (ix / (hw - 1)) * W;
                const gy = (iz / (hh - 1)) * H;
                const dx = gx - cx;
                const dy = gy - cy;
                const dist = Math.sqrt(dx * dx + dy * dy);

                if (dist < cupRadius) {
                    const idx = iz * hw + ix;
                    const ci = idx * 3;
                    const t = dist / cupRadius;
                    const dip = depth * (1 - t * t);
                    this.heightData[idx] -= dip;
                    const blend = (1 - t) * 0.7;
                    colors[ci] = colors[ci] * (1 - blend) + cr * blend;
                    colors[ci + 1] = colors[ci + 1] * (1 - blend) + cg * blend;
                    colors[ci + 2] = colors[ci + 2] * (1 - blend) + cb * blend;
                }
            }
        }
    },

    // ── Water inlet — carves terrain to water level so ocean shows through ──
    _applyWaterInlet(cx, cy, radius, hw, hh, W, H, colors, cr, cg, cb, waterLevel) {
        const edgeR = radius * 1.2; // transition zone
        const minIX = Math.max(0, Math.floor(((cx - edgeR) / W) * (hw - 1)) - 1);
        const maxIX = Math.min(hw - 1, Math.ceil(((cx + edgeR) / W) * (hw - 1)) + 1);
        const minIZ = Math.max(0, Math.floor(((cy - edgeR) / H) * (hh - 1)) - 1);
        const maxIZ = Math.min(hh - 1, Math.ceil(((cy + edgeR) / H) * (hh - 1)) + 1);

        for (let iz = minIZ; iz <= maxIZ; iz++) {
            for (let ix = minIX; ix <= maxIX; ix++) {
                const gx = (ix / (hw - 1)) * W;
                const gy = (iz / (hh - 1)) * H;
                const dx = gx - cx;
                const dy = gy - cy;
                const dist = Math.sqrt(dx * dx + dy * dy);

                if (dist < edgeR) {
                    const idx = iz * hw + ix;
                    const ci = idx * 3;

                    if (dist < radius * 0.8) {
                        // Fully submerged — drop to water level
                        this.heightData[idx] = waterLevel;
                        colors[ci] = cr;
                        colors[ci + 1] = cg;
                        colors[ci + 2] = cb;
                    } else {
                        // Cliff edge transition
                        const t = (dist - radius * 0.8) / (edgeR - radius * 0.8);
                        const curve = t * t * (3 - 2 * t); // smoothstep
                        const targetH = waterLevel + (this.heightData[idx] - waterLevel) * curve;
                        this.heightData[idx] = targetH;
                        const blend = 1 - curve;
                        colors[ci] = colors[ci] * (1 - blend) + cr * blend;
                        colors[ci + 1] = colors[ci + 1] * (1 - blend) + cg * blend;
                        colors[ci + 2] = colors[ci + 2] * (1 - blend) + cb * blend;
                    }
                }
            }
        }
    },

    // ── Sand bunker (bowl depression, never below water) ──
    _applyBunker(cx, cy, radius, depth, hw, hh, W, H, colors, cr, cg, cb) {
        const lipR = radius * 1.25;     // raised grassy lip zone
        const outerR = radius * 1.5;    // fade-out zone
        const lipHeight = 6;            // how much the lip rises above ground
        const MIN_HEIGHT = 0;           // never below base level (water plane is at -1.5)
        const minIX = Math.max(0, Math.floor(((cx - outerR) / W) * (hw - 1)) - 1);
        const maxIX = Math.min(hw - 1, Math.ceil(((cx + outerR) / W) * (hw - 1)) + 1);
        const minIZ = Math.max(0, Math.floor(((cy - outerR) / H) * (hh - 1)) - 1);
        const maxIZ = Math.min(hh - 1, Math.ceil(((cy + outerR) / H) * (hh - 1)) + 1);

        // Sample center height to compute safe depth
        const centerIX = Math.round((cx / W) * (hw - 1));
        const centerIZ = Math.round((cy / H) * (hh - 1));
        const centerIdx = Math.max(0, Math.min(hw * hh - 1, centerIZ * hw + centerIX));
        const groundH = this.heightData[centerIdx];
        // Skip bunker entirely if center is at/below water
        if (groundH < MIN_HEIGHT) return;

        // Check terrain flatness — sample at 8 points around the bunker edge
        // Skip if any edge point differs too much from center (cliff/ridge edge)
        const sampleR = radius * 1.1;
        for (let a = 0; a < 8; a++) {
            const angle = a * Math.PI / 4;
            const sx = cx + Math.cos(angle) * sampleR;
            const sy = cy + Math.sin(angle) * sampleR;
            const six = Math.round((sx / W) * (hw - 1));
            const siz = Math.round((sy / H) * (hh - 1));
            if (six < 0 || six >= hw || siz < 0 || siz >= hh) return;
            const sIdx = siz * hw + six;
            const sH = this.heightData[sIdx];
            // If edge is much higher or lower than center, terrain is uneven
            if (Math.abs(sH - groundH) > 4) return;
        }

        // Clamp depth so floor never goes below MIN_HEIGHT
        const safeDepth = Math.min(depth, Math.max(0, groundH - MIN_HEIGHT));

        for (let iz = minIZ; iz <= maxIZ; iz++) {
            for (let ix = minIX; ix <= maxIX; ix++) {
                const gx = (ix / (hw - 1)) * W;
                const gy = (iz / (hh - 1)) * H;
                const dx = gx - cx;
                const dy = gy - cy;
                const dist = Math.sqrt(dx * dx + dy * dy);

                if (dist < outerR) {
                    const idx = iz * hw + ix;
                    const ci = idx * 3;

                    // Skip vertices already at/below water level (carved by water inlet)
                    if (this.heightData[idx] < MIN_HEIGHT) continue;

                    if (dist < radius * 0.35) {
                        // Flat bottom of the bunker (smaller flat area = more bowl-like)
                        this.heightData[idx] = Math.max(MIN_HEIGHT, this.heightData[idx] - safeDepth);
                        colors[ci] = cr;
                        colors[ci + 1] = cg;
                        colors[ci + 2] = cb;
                    } else if (dist < radius) {
                        // Steep wall from flat bottom to lip
                        const t = (dist - radius * 0.35) / (radius * 0.65);
                        const curve = t * t;
                        this.heightData[idx] = Math.max(MIN_HEIGHT, this.heightData[idx] - safeDepth * (1 - curve));
                        const blend = 1 - curve * 0.5;
                        colors[ci] = colors[ci] * (1 - blend) + cr * blend;
                        colors[ci + 1] = colors[ci + 1] * (1 - blend) + cg * blend;
                        colors[ci + 2] = colors[ci + 2] * (1 - blend) + cb * blend;
                    } else if (dist < lipR) {
                        // Raised lip
                        const t = (dist - radius) / (lipR - radius);
                        const lipCurve = Math.cos(t * Math.PI * 0.5);
                        this.heightData[idx] += lipHeight * lipCurve;
                    } else {
                        // Outer fade
                        const t = (dist - lipR) / (outerR - lipR);
                        const fade = 1 - t * t;
                        this.heightData[idx] += lipHeight * 0.1 * fade;
                    }
                }
            }
        }
    },

    // ── Lighter putting-green color around holes ──
    _applyGreenColor(cx, cy, radius, hw, hh, W, H, colors, cr, cg, cb) {
        const minIX = Math.max(0, Math.floor(((cx - radius) / W) * (hw - 1)) - 1);
        const maxIX = Math.min(hw - 1, Math.ceil(((cx + radius) / W) * (hw - 1)) + 1);
        const minIZ = Math.max(0, Math.floor(((cy - radius) / H) * (hh - 1)) - 1);
        const maxIZ = Math.min(hh - 1, Math.ceil(((cy + radius) / H) * (hh - 1)) + 1);

        for (let iz = minIZ; iz <= maxIZ; iz++) {
            for (let ix = minIX; ix <= maxIX; ix++) {
                const gx = (ix / (hw - 1)) * W;
                const gy = (iz / (hh - 1)) * H;
                const dx = gx - cx;
                const dy = gy - cy;
                const dist = Math.sqrt(dx * dx + dy * dy);

                if (dist < radius) {
                    const idx = iz * hw + ix;
                    const ci = idx * 3;
                    const t = dist / radius;
                    const blend = (1 - t * t) * 0.5;
                    colors[ci] = colors[ci] * (1 - blend) + cr * blend;
                    colors[ci + 1] = colors[ci + 1] * (1 - blend) + cg * blend;
                    colors[ci + 2] = colors[ci + 2] * (1 - blend) + cb * blend;
                }
            }
        }
    },

    // ── Detect steep slopes and color them brown (cliff faces) ──
    _applyCliffColors(hw, hh, colors, dirtR, dirtG, dirtB) {
        for (let iz = 0; iz < hh; iz++) {
            for (let ix = 0; ix < hw; ix++) {
                const idx = iz * hw + ix;
                const h = this.heightData[idx];

                // How much higher is the tallest neighbor?
                let maxAbove = 0;
                if (ix > 0) maxAbove = Math.max(maxAbove, this.heightData[idx - 1] - h);
                if (ix < hw - 1) maxAbove = Math.max(maxAbove, this.heightData[idx + 1] - h);
                if (iz > 0) maxAbove = Math.max(maxAbove, this.heightData[(iz - 1) * hw + ix] - h);
                if (iz < hh - 1) maxAbove = Math.max(maxAbove, this.heightData[(iz + 1) * hw + ix] - h);

                if (maxAbove > 1.5) {
                    const blend = Math.min(1, (maxAbove - 1.5) / 3);
                    const ci = idx * 3;
                    colors[ci] = colors[ci] * (1 - blend) + dirtR * blend;
                    colors[ci + 1] = colors[ci + 1] * (1 - blend) + dirtG * blend;
                    colors[ci + 2] = colors[ci + 2] * (1 - blend) + dirtB * blend;
                }
            }
        }
    },

    // ── Sample heightmap at game coordinates ──
    getTerrainHeight(gx, gy) {
        if (!this.heightData) return 0;
        const fx = (gx / C.WIDTH) * (this.heightW - 1);
        const fz = (gy / C.HEIGHT) * (this.heightH - 1);
        const ix = Math.floor(fx);
        const iz = Math.floor(fz);
        const tx = fx - ix;
        const tz = fz - iz;

        const ix0 = Math.max(0, Math.min(this.heightW - 1, ix));
        const ix1 = Math.max(0, Math.min(this.heightW - 1, ix + 1));
        const iz0 = Math.max(0, Math.min(this.heightH - 1, iz));
        const iz1 = Math.max(0, Math.min(this.heightH - 1, iz + 1));

        const h00 = this.heightData[iz0 * this.heightW + ix0];
        const h10 = this.heightData[iz0 * this.heightW + ix1];
        const h01 = this.heightData[iz1 * this.heightW + ix0];
        const h11 = this.heightData[iz1 * this.heightW + ix1];

        const h0 = h00 * (1 - tx) + h10 * tx;
        const h1 = h01 * (1 - tx) + h11 * tx;
        return h0 * (1 - tz) + h1 * tz;
    },

    // ══════════════════════════════════════
    //  BALL
    // ══════════════════════════════════════

    _createBall() {
        const geo = new THREE.SphereGeometry(C.BALL_3D_RADIUS, 24, 24);
        const mat = new THREE.MeshPhongMaterial({
            color: 0xffffff, shininess: 90, specular: 0x555555,
        });
        this.ballMesh = new THREE.Mesh(geo, mat);
        this.ballMesh.castShadow = true;
        this.ballMesh.position.y = C.BALL_3D_RADIUS;
        this.scene.add(this.ballMesh);

        const sGeo = new THREE.CircleGeometry(C.BALL_3D_RADIUS * 1.2, 16);
        const sMat = new THREE.MeshBasicMaterial({
            color: 0x000000, transparent: true, opacity: 0.25,
        });
        this.ballShadow = new THREE.Mesh(sGeo, sMat);
        this.ballShadow.rotation.x = -Math.PI / 2;
        this.ballShadow.position.y = 0.2;
        this.scene.add(this.ballShadow);
    },

    // ══════════════════════════════════════
    //  AIM DOTS
    // ══════════════════════════════════════

    _createAimDots() {
        const geo = new THREE.SphereGeometry(2.5, 8, 8);
        this.aimDots = [];
        for (let i = 0; i < this.AIM_DOT_COUNT; i++) {
            const mat = new THREE.MeshBasicMaterial({
                color: 0xffffff, transparent: true, opacity: 0.7,
            });
            const dot = new THREE.Mesh(geo, mat);
            dot.visible = false;
            this.scene.add(dot);
            this.aimDots.push(dot);
        }

        const rGeo = new THREE.RingGeometry(12, 14, 32);
        const rMat = new THREE.MeshBasicMaterial({
            color: 0x4caf50, transparent: true, opacity: 0.6, side: THREE.DoubleSide,
        });
        this.aimRing = new THREE.Mesh(rGeo, rMat);
        this.aimRing.rotation.x = -Math.PI / 2;
        this.aimRing.visible = false;
        this.scene.add(this.aimRing);
    },

    // ══════════════════════════════════════
    //  TREES
    // ══════════════════════════════════════

    // Geometry cache for tree parts — cleared on each buildCourse
    _treeConeCache: {},
    _treeCylinderCache: {},
    _treeDodecaCache: {},

    _getConeGeo(radius, height, segments) {
        const key = `${radius.toFixed(1)}_${height}_${segments}`;
        if (!this._treeConeCache[key]) {
            this._treeConeCache[key] = new THREE.ConeGeometry(radius, height, segments);
        }
        return this._treeConeCache[key];
    },

    _getCylinderGeo(topR, bottomR, height, segments) {
        const key = `${topR.toFixed(2)}_${bottomR.toFixed(2)}_${height.toFixed(1)}_${segments}`;
        if (!this._treeCylinderCache[key]) {
            this._treeCylinderCache[key] = new THREE.CylinderGeometry(topR, bottomR, height, segments);
        }
        return this._treeCylinderCache[key];
    },

    _getDodecaGeo(radius, detail) {
        const key = `${radius.toFixed(1)}_${detail}`;
        if (!this._treeDodecaCache[key]) {
            this._treeDodecaCache[key] = new THREE.DodecahedronGeometry(radius, detail);
        }
        return this._treeDodecaCache[key];
    },

    _createTree(obs, castShadow = true) {
        const pos = this.g2w(obs.x, obs.y);
        const group = new THREE.Group();
        const baseY = this.getTerrainHeight(obs.x, obs.y);
        group.position.set(pos.x, Math.max(0, baseY), pos.z);

        const pr = ((obs.x * 73.1 + obs.y * 137.3) % 1000) / 1000;
        // Bias toward conifers (85%) to match reference style
        const isConifer = pr < 0.85;

        const trunkHeight = 25 + pr * 15;
        const tGeo = this._getCylinderGeo(
            obs.trunkRadius * 0.35, obs.trunkRadius, trunkHeight, 6
        );
        const tMat = new THREE.MeshLambertMaterial({ color: 0x5d4037 });
        const trunk = new THREE.Mesh(tGeo, tMat);
        trunk.position.y = trunkHeight / 2;
        trunk.castShadow = castShadow;
        group.add(trunk);

        if (isConifer) {
            const layers = 3 + Math.floor(pr * 2);
            const baseRadius = obs.canopyRadius * 1.1;
            const layerH = 14;
            const greens = [0x1b5e20, 0x2e7d32, 0x388e3c, 0x43a047];
            for (let i = 0; i < layers; i++) {
                const t = i / layers;
                const radius = baseRadius * (1 - t * 0.55);
                const cone = new THREE.Mesh(
                    this._getConeGeo(radius, layerH, 7),
                    new THREE.MeshLambertMaterial({ color: greens[i % greens.length] })
                );
                cone.position.y = trunkHeight - 5 + i * (layerH * 0.55);
                cone.rotation.y = pr * Math.PI * 2 + i * 0.7;
                cone.castShadow = castShadow;
                group.add(cone);
            }
        } else {
            const cr = obs.canopyRadius;
            const clusters = [
                { x: 0, y: trunkHeight + cr * 0.5, z: 0, s: 1.0 },
                { x: cr * 0.4, y: trunkHeight + cr * 0.7, z: cr * 0.3, s: 0.7 },
                { x: -cr * 0.35, y: trunkHeight + cr * 0.3, z: -cr * 0.3, s: 0.75 },
                { x: cr * 0.15, y: trunkHeight + cr * 0.9, z: -cr * 0.2, s: 0.5 },
            ];
            const greens = [0x2e7d32, 0x388e3c, 0x43a047, 0x4caf50];
            for (let i = 0; i < clusters.length; i++) {
                const cl = clusters[i];
                const mesh = new THREE.Mesh(
                    this._getDodecaGeo(cr * cl.s, 1),
                    new THREE.MeshLambertMaterial({ color: greens[i] })
                );
                mesh.position.set(cl.x, cl.y, cl.z);
                mesh.rotation.set(pr * 2, pr * 3 + i, pr + i * 0.5);
                mesh.castShadow = castShadow;
                group.add(mesh);
            }
        }

        const scale = 0.85 + pr * 0.3;
        group.scale.set(scale, scale, scale);
        this.courseGroup.add(group);
        this.obstacleMeshes.push({ mesh: group, obs, type: 'tree' });
    },

    // ── Add dense decorative trees along cliff edges (merged geometry) ──
    _addDecorativeTrees(course) {
        this.decorativeTrees = [];
        const hw = this.heightW, hh = this.heightH;
        const W = C.WIDTH, H = C.HEIGHT;

        // Collect geometry arrays grouped by color hex
        const geosByColor = {};
        const addGeo = (colorHex, geometry) => {
            if (!geosByColor[colorHex]) geosByColor[colorHex] = [];
            geosByColor[colorHex].push(geometry);
        };

        const trunkColor = 0x5d4037;
        const greensConifer = [0x1b5e20, 0x2e7d32, 0x388e3c, 0x43a047];
        const greensDecid = [0x2e7d32, 0x388e3c, 0x43a047, 0x4caf50];

        const _m = new THREE.Matrix4();
        const _pos = new THREE.Vector3();
        const _quat = new THREE.Quaternion();
        const _euler = new THREE.Euler();
        const _scale = new THREE.Vector3();

        for (let iz = 4; iz < hh - 4; iz += 5) {
            for (let ix = 4; ix < hw - 4; ix += 5) {
                const idx = iz * hw + ix;
                const h = this.heightData[idx];
                if (h < 1) continue;

                let nearCliff = false;
                for (let dz = -2; dz <= 2 && !nearCliff; dz++) {
                    for (let dx = -2; dx <= 2 && !nearCliff; dx++) {
                        const ni = (iz + dz) * hw + (ix + dx);
                        if (ni >= 0 && ni < hw * hh && h - this.heightData[ni] > 4) {
                            nearCliff = true;
                        }
                    }
                }
                if (!nearCliff) continue;

                const gx = (ix / (hw - 1)) * W;
                const gy = (iz / (hh - 1)) * H;

                let tooClose = false;
                for (const hole of course.holes) {
                    if ((gx - hole.x) * (gx - hole.x) + (gy - hole.y) * (gy - hole.y) < 50 * 50) {
                        tooClose = true;
                        break;
                    }
                }
                if (tooClose) continue;
                if ((gx - course.tee.x) * (gx - course.tee.x) + (gy - course.tee.y) * (gy - course.tee.y) < 40 * 40) continue;

                // Reduced density: ~10% of cliff-edge positions
                const hash = ((ix * 73 + iz * 137) % 100) / 100;
                if (hash > 0.10) continue;

                const trunkRadius = 2.5 + hash * 2;
                const canopyRadius = 13 + hash * 8;
                const pr = ((gx * 73.1 + gy * 137.3) % 1000) / 1000;
                const isConifer = pr < 0.85;
                const trunkHeight = 25 + pr * 15;
                const treeScale = 0.85 + pr * 0.3;

                // World position of this tree
                const pos = this.g2w(gx, gy);
                const baseY = Math.max(0, this.getTerrainHeight(gx, gy));

                // --- Trunk ---
                const tGeo = new THREE.CylinderGeometry(
                    trunkRadius * 0.35, trunkRadius, trunkHeight, 6
                );
                _pos.set(pos.x, baseY + (trunkHeight / 2) * treeScale, pos.z);
                _scale.set(treeScale, treeScale, treeScale);
                _m.compose(_pos, new THREE.Quaternion(), _scale);
                tGeo.applyMatrix4(_m);
                addGeo(trunkColor, tGeo);

                if (isConifer) {
                    const layers = 3 + Math.floor(pr * 2);
                    const baseRad = canopyRadius * 1.1;
                    const layerH = 14;
                    for (let i = 0; i < layers; i++) {
                        const t = i / layers;
                        const radius = baseRad * (1 - t * 0.55);
                        const cGeo = new THREE.ConeGeometry(radius, layerH, 7);
                        const cy = trunkHeight - 5 + i * (layerH * 0.55);
                        _euler.set(0, pr * Math.PI * 2 + i * 0.7, 0);
                        _quat.setFromEuler(_euler);
                        _pos.set(pos.x, baseY + cy * treeScale, pos.z);
                        _scale.set(treeScale, treeScale, treeScale);
                        _m.compose(_pos, _quat, _scale);
                        cGeo.applyMatrix4(_m);
                        addGeo(greensConifer[i % greensConifer.length], cGeo);
                    }
                } else {
                    const cr = canopyRadius;
                    const clusters = [
                        { x: 0, y: trunkHeight + cr * 0.5, z: 0, s: 1.0 },
                        { x: cr * 0.4, y: trunkHeight + cr * 0.7, z: cr * 0.3, s: 0.7 },
                        { x: -cr * 0.35, y: trunkHeight + cr * 0.3, z: -cr * 0.3, s: 0.75 },
                        { x: cr * 0.15, y: trunkHeight + cr * 0.9, z: -cr * 0.2, s: 0.5 },
                    ];
                    for (let i = 0; i < clusters.length; i++) {
                        const cl = clusters[i];
                        const dGeo = new THREE.DodecahedronGeometry(cr * cl.s, 1);
                        _euler.set(pr * 2, pr * 3 + i, pr + i * 0.5);
                        _quat.setFromEuler(_euler);
                        _pos.set(
                            pos.x + cl.x * treeScale,
                            baseY + cl.y * treeScale,
                            pos.z + cl.z * treeScale
                        );
                        _scale.set(treeScale, treeScale, treeScale);
                        _m.compose(_pos, _quat, _scale);
                        dGeo.applyMatrix4(_m);
                        addGeo(greensDecid[i], dGeo);
                    }
                }

                this.decorativeTrees.push({ x: gx, y: gy });
            }
        }

        // Merge each color group into a single mesh
        const utils = THREE.BufferGeometryUtils;
        const mergeGeos = utils
            ? (utils.mergeGeometries || utils.mergeBufferGeometries).bind(utils)
            : null;

        if (!mergeGeos) return;

        for (const colorHex of Object.keys(geosByColor)) {
            const geos = geosByColor[colorHex];
            if (geos.length === 0) continue;
            const merged = mergeGeos(geos);
            if (!merged) continue;
            const mat = new THREE.MeshLambertMaterial({ color: parseInt(colorHex) });
            const mesh = new THREE.Mesh(merged, mat);
            mesh.castShadow = false;
            mesh.receiveShadow = false;
            this.courseGroup.add(mesh);
        }
    },

    // ══════════════════════════════════════
    //  BUILD COURSE
    // ══════════════════════════════════════

    buildCourse(course) {
        if (this.courseGroup) {
            this.scene.remove(this.courseGroup);
        }
        this.courseGroup = new THREE.Group();
        this.flagGroups = [];
        this.obstacleMeshes = [];

        // Clear geometry caches
        this._treeConeCache = {};
        this._treeCylinderCache = {};
        this._treeDodecaCache = {};

        // Build heightmap terrain
        this._buildTerrain(course);

        // Water plane (large, covers entire background)
        if (!this._waterPlane) {
            const waterGeo = new THREE.PlaneGeometry(3000, 2000);
            const waterMat = new THREE.MeshLambertMaterial({
                color: 0x2e8bc0,
                transparent: true,
                opacity: 0.88,
            });
            this._waterPlane = new THREE.Mesh(waterGeo, waterMat);
            this._waterPlane.rotation.x = -Math.PI / 2;
            this._waterPlane.position.y = -1.5;
            this._waterPlane.receiveShadow = true;
            this.scene.add(this._waterPlane);
        }

        // Tee marker
        const tPos = this.g2w(course.tee.x, course.tee.y);
        const teeY = Math.max(0, this.getTerrainHeight(course.tee.x, course.tee.y));
        const tGeo = new THREE.CylinderGeometry(8, 8, 1, 16);
        const tMat = new THREE.MeshLambertMaterial({ color: 0xdddddd });
        this.teeMesh = new THREE.Mesh(tGeo, tMat);
        this.teeMesh.position.set(tPos.x, teeY + 0.5, tPos.z);
        this.teeMesh.receiveShadow = true;
        this.courseGroup.add(this.teeMesh);

        // Hole rims and flags
        for (const hole of course.holes) {
            const pos = this.g2w(hole.x, hole.y);
            const rimY = this.getTerrainHeight(hole.x + C.HOLE_RADIUS, hole.y) + 0.3;

            // White cup rim flush with terrain
            const cupGeo = new THREE.RingGeometry(C.HOLE_RADIUS - 1, C.HOLE_RADIUS + 1, 32);
            const cupMat = new THREE.MeshLambertMaterial({ color: 0xeeeeee, side: THREE.DoubleSide });
            const cup = new THREE.Mesh(cupGeo, cupMat);
            cup.rotation.x = -Math.PI / 2;
            cup.position.set(pos.x, rimY, pos.z);
            this.courseGroup.add(cup);

            // Flag
            const flagGroup = new THREE.Group();
            flagGroup.position.set(pos.x + 2, rimY - 0.3, pos.z);

            const pole = new THREE.Mesh(
                new THREE.CylinderGeometry(0.8, 0.8, 45, 8),
                new THREE.MeshLambertMaterial({ color: 0x999999 })
            );
            pole.position.y = 22.5;
            pole.castShadow = true;
            flagGroup.add(pole);

            const flagColors = [0xe74c3c, 0x2ecc71, 0x3498db, 0xf39c12, 0x9b59b6];
            const fColor = flagColors[hole.index % flagColors.length];

            const fShape = new THREE.Shape();
            fShape.moveTo(0, 0);
            fShape.lineTo(18, -5);
            fShape.lineTo(0, -12);
            fShape.closePath();
            const flag = new THREE.Mesh(
                new THREE.ShapeGeometry(fShape),
                new THREE.MeshLambertMaterial({ color: fColor, side: THREE.DoubleSide })
            );
            flag.position.set(0, 45, 0);
            flag.castShadow = true;
            flagGroup.add(flag);

            this.courseGroup.add(flagGroup);
            this.flagGroups.push({ group: flagGroup, holeIndex: hole.index });
        }

        // Course obstacle meshes (water is handled by terrain carving — ocean shows through)
        for (const obs of course.obstacles) {
            if (obs.type === ObstacleType.WATER) {
                // No mesh needed — terrain is carved to water level, ocean plane shows through
                continue;
            } else if (obs.type === ObstacleType.TREE) {
                this._createTree(obs);
            } else if (obs.type === ObstacleType.WALL) {
                const pos = this.g2w(obs.x, obs.y);
                const baseY = Math.max(0, this.getTerrainHeight(obs.x, obs.y));
                const mesh = new THREE.Mesh(
                    new THREE.BoxGeometry(obs.length, 18, obs.thickness),
                    new THREE.MeshLambertMaterial({ color: 0x5d4e37 })
                );
                mesh.position.set(pos.x, baseY + 9, pos.z);
                mesh.rotation.y = -obs.angle;
                mesh.castShadow = true;
                mesh.receiveShadow = true;
                this.courseGroup.add(mesh);
                this.obstacleMeshes.push({ mesh, obs, type: 'wall' });
            }
        }

        // Dense decorative trees along cliff edges
        this._addDecorativeTrees(course);

        this.scene.add(this.courseGroup);
    },

    // ══════════════════════════════════════
    //  UPDATE METHODS
    // ══════════════════════════════════════

    updateBall(gs) {
        const pos = this.g2w(gs.ball.x, gs.ball.y);
        const terrainY = this.getTerrainHeight(gs.ball.x, gs.ball.y);
        let ballY = Math.max(0, terrainY) + C.BALL_3D_RADIUS;

        if (gs.ballInAir && gs.ball._arcZ) {
            ballY = Math.max(0, terrainY) + C.BALL_3D_RADIUS + gs.ball._arcZ;
        }

        // Check if ball is over water — let it sink below surface
        let overWater = false;
        if (gs.course && !gs.ballInAir) {
            for (const obs of gs.course.obstacles) {
                if (obs.type === ObstacleType.WATER) {
                    const dx = gs.ball.x - obs.x;
                    const dy = gs.ball.y - obs.y;
                    if (dx * dx + dy * dy < obs.radius * obs.radius) {
                        overWater = true;
                        break;
                    }
                }
            }
        }
        if (overWater) {
            // Ball sinks to water surface level
            ballY = -1.0;
        }

        this.ballMesh.position.set(pos.x, ballY, pos.z);

        const shadowY = Math.max(0, terrainY) + 0.3;
        this.ballShadow.position.set(pos.x, shadowY, pos.z);
        const shadowScale = gs.ballInAir ? 0.5 : 1;
        this.ballShadow.scale.set(shadowScale, shadowScale, shadowScale);

        const visible = gs.screen === Screen.PLAYING || gs.screen === Screen.HOLE_COMPLETE;
        this.ballMesh.visible = visible && !overWater;
        this.ballShadow.visible = visible && !overWater;
    },

    updateFlags(gs) {
        if (!gs.course) return;
        for (const fg of this.flagGroups) {
            const hole = gs.course.holes[fg.holeIndex];
            fg.group.visible = !hole.sunk;
        }
    },

    updateAim(gs, input) {
        if (!input.dragging || input.power < 0.05 || gs.screen !== Screen.PLAYING) {
            for (const d of this.aimDots) d.visible = false;
            this.aimRing.visible = false;
            return;
        }

        const club = Clubs[gs.selectedClub];
        const maxDist = club.power * 12;
        const dist = input.power * maxDist;

        let color;
        if (input.power < 0.33) color = 0x4caf50;
        else if (input.power < 0.66) color = 0xff9800;
        else color = 0xf44336;

        const ballWorld = this.g2w(gs.ball.x, gs.ball.y);
        const steps = Math.min(Math.floor(dist / 8), this.AIM_DOT_COUNT);

        for (let i = 0; i < this.AIM_DOT_COUNT; i++) {
            if (i < steps) {
                const t = (i + 1) / steps;
                const dx = input.aimVector.x * dist * t;
                const dy = input.aimVector.y * dist * t;
                const dotGX = gs.ball.x + dx;
                const dotGY = gs.ball.y + dy;
                const dotPos = this.g2w(dotGX, dotGY);

                let dotY = Math.max(0, this.getTerrainHeight(dotGX, dotGY)) + 2;
                const aimClub = Clubs[gs.selectedClub];
                if (aimClub.arcHeight) {
                    dotY += Math.sin(t * Math.PI) * aimClub.arcHeight * input.power * 0.5;
                }

                this.aimDots[i].position.set(dotPos.x, dotY, dotPos.z);
                this.aimDots[i].material.color.setHex(color);
                this.aimDots[i].material.opacity = 0.7 * (1 - t * 0.4);
                this.aimDots[i].visible = true;
            } else {
                this.aimDots[i].visible = false;
            }
        }

        const ballTerrainY = Math.max(0, this.getTerrainHeight(gs.ball.x, gs.ball.y));
        this.aimRing.position.set(ballWorld.x, ballTerrainY + 1, ballWorld.z);
        const ringScale = 1 + input.power * 1.5;
        this.aimRing.scale.set(ringScale, ringScale, ringScale);
        this.aimRing.material.color.setHex(color);
        this.aimRing.visible = true;
    },

    updateCamera(gs, dt) {
        let targetPos, targetLookAt;

        if (gs.screen === Screen.PLAYING || gs.screen === Screen.HOLE_COMPLETE) {
            const ballWorld = this.g2w(gs.ball.x, gs.ball.y);
            targetLookAt = new THREE.Vector3(ballWorld.x, 0, ballWorld.z);
            const d = C.CAM_FOLLOW_DIST * this.camZoom;
            const h = C.CAM_FOLLOW_HEIGHT * this.camZoom;
            targetPos = new THREE.Vector3(
                ballWorld.x + Math.sin(this.camAngle) * d,
                h,
                ballWorld.z + Math.cos(this.camAngle) * d
            );
        } else {
            targetLookAt = new THREE.Vector3(0, 0, 0);
            targetPos = new THREE.Vector3(0, C.CAM_OVERVIEW_HEIGHT, C.CAM_OVERVIEW_DIST);
        }

        this.camPos.lerp(targetPos, C.CAM_LERP);
        this.camLookAt.lerp(targetLookAt, C.CAM_LERP);
        this.camera.position.copy(this.camPos);
        this.camera.lookAt(this.camLookAt);
    },

    updateWaterAnimation(time) {
        if (this._waterPlane) {
            this._waterPlane.position.y = -1.5 + Math.sin(time * 1.2) * 0.3;
        }
        // Water is now terrain-carved — no pond circle meshes to animate
    },

    render() {
        this.renderer.render(this.scene, this.camera);
    },
};
