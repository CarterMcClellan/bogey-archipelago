const Animations = {
    trails: [],
    effects: [],
    meshPool: [],
    effectMeshes: [],
    scene: null,

    init(scene) {
        this.scene = scene;

        // Pre-create trail particle meshes
        const tGeo = new THREE.SphereGeometry(2.5, 6, 6);
        for (let i = 0; i < C.TRAIL_LENGTH; i++) {
            const mat = new THREE.MeshBasicMaterial({
                color: 0xffffff,
                transparent: true,
                opacity: 0,
            });
            const mesh = new THREE.Mesh(tGeo, mat);
            mesh.visible = false;
            scene.add(mesh);
            this.meshPool.push(mesh);
        }
    },

    startTrail() {
        // Trail is managed per-frame in update
    },

    addTrailPoint(gx, gy) {
        this.trails.push({ gx, gy, alpha: 1 });
        if (this.trails.length > C.TRAIL_LENGTH) {
            this.trails.shift();
        }
    },

    startSink(gs, gx, gy) {
        this.effects.push({
            type: 'sink',
            gx, gy,
            frame: 0,
            duration: C.SINK_DURATION,
            meshes: this._createSinkMeshes(gx, gy),
        });
    },

    startSplash(gs, gx, gy) {
        const particles = [];
        for (let i = 0; i < 10; i++) {
            const angle = (i / 10) * Math.PI * 2;
            const speed = 1.5 + Math.random() * 2.5;
            const geo = new THREE.SphereGeometry(1.5 + Math.random() * 2, 6, 6);
            const mat = new THREE.MeshBasicMaterial({
                color: 0x64b4ff,
                transparent: true,
                opacity: 1,
            });
            const mesh = new THREE.Mesh(geo, mat);
            const pos = Renderer3D.g2w(gx, gy);
            mesh.position.set(pos.x, 3, pos.z);
            this.scene.add(mesh);
            particles.push({ mesh, angle, speed, vy: 3 + Math.random() * 2 });
        }
        this.effects.push({
            type: 'splash',
            gx, gy,
            frame: 0,
            duration: C.SPLASH_DURATION,
            particles,
        });
    },

    _createSinkMeshes(gx, gy) {
        const pos = Renderer3D.g2w(gx, gy);
        const meshes = [];

        // Expanding ring
        const rGeo = new THREE.TorusGeometry(5, 1.5, 8, 24);
        const rMat = new THREE.MeshBasicMaterial({
            color: 0xffd700,
            transparent: true,
            opacity: 1,
        });
        const ring = new THREE.Mesh(rGeo, rMat);
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(pos.x, 1, pos.z);
        this.scene.add(ring);
        meshes.push(ring);

        // Glow disc
        const gGeo = new THREE.CircleGeometry(5, 16);
        const gMat = new THREE.MeshBasicMaterial({
            color: 0xffd700,
            transparent: true,
            opacity: 0.5,
        });
        const glow = new THREE.Mesh(gGeo, gMat);
        glow.rotation.x = -Math.PI / 2;
        glow.position.set(pos.x, 0.5, pos.z);
        this.scene.add(glow);
        meshes.push(glow);

        return meshes;
    },

    update(gs) {
        // Update trail
        if (gs.ballMoving && !gs.ballInAir) {
            this.addTrailPoint(gs.ball.x, gs.ball.y);
        }

        // Fade trail
        for (let i = this.trails.length - 1; i >= 0; i--) {
            this.trails[i].alpha -= C.TRAIL_FADE;
            if (this.trails[i].alpha <= 0) {
                this.trails.splice(i, 1);
            }
        }

        // Update trail meshes
        for (let i = 0; i < this.meshPool.length; i++) {
            if (i < this.trails.length) {
                const t = this.trails[i];
                const pos = Renderer3D.g2w(t.gx, t.gy);
                this.meshPool[i].position.set(pos.x, 2, pos.z);
                this.meshPool[i].material.opacity = t.alpha * 0.5;
                this.meshPool[i].visible = true;
            } else {
                this.meshPool[i].visible = false;
            }
        }

        // Update effects
        for (let i = this.effects.length - 1; i >= 0; i--) {
            const fx = this.effects[i];
            fx.frame++;
            const t = fx.frame / fx.duration;

            if (fx.type === 'sink' && fx.meshes) {
                const ring = fx.meshes[0];
                const glow = fx.meshes[1];
                const scale = 1 + t * 5;
                ring.scale.set(scale, scale, scale);
                ring.material.opacity = 1 - t;
                glow.scale.set(scale * 0.6, scale * 0.6, scale * 0.6);
                glow.material.opacity = 0.5 * (1 - t);
            }

            if (fx.type === 'splash' && fx.particles) {
                for (const p of fx.particles) {
                    p.mesh.position.x += Math.cos(p.angle) * p.speed;
                    p.mesh.position.z += Math.sin(p.angle) * p.speed;
                    p.mesh.position.y += p.vy;
                    p.vy -= 0.3; // gravity
                    p.mesh.material.opacity = 1 - t;
                    const s = 1 - t * 0.5;
                    p.mesh.scale.set(s, s, s);
                }
            }

            if (fx.frame >= fx.duration) {
                // Cleanup meshes
                if (fx.meshes) {
                    for (const m of fx.meshes) this.scene.remove(m);
                }
                if (fx.particles) {
                    for (const p of fx.particles) this.scene.remove(p.mesh);
                }
                this.effects.splice(i, 1);
            }
        }
    },

    clear() {
        this.trails = [];
        for (const m of this.meshPool) m.visible = false;
        for (const fx of this.effects) {
            if (fx.meshes) for (const m of fx.meshes) this.scene.remove(m);
            if (fx.particles) for (const p of fx.particles) this.scene.remove(p.mesh);
        }
        this.effects = [];
    },
};
