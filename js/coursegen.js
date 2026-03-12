// Returns approximate collision radius for an obstacle
function _obstacleFootprint(type, x, y, existing) {
    switch (type) {
        case ObstacleType.SAND:
            return (existing && existing.radius) ? existing.radius * 1.5 : C.SAND_RADIUS * 1.5;
        case ObstacleType.TREE:
            return (existing && existing.canopyRadius) ? existing.canopyRadius : C.TREE_CANOPY_RADIUS;
        case ObstacleType.WALL:
            return (existing && existing.length) ? existing.length * 0.5 : C.WALL_LENGTH * 0.5;
        case ObstacleType.WATER:
            return (existing && existing.radius) ? existing.radius : C.WATER_RADIUS;
        default:
            return 30;
    }
}

function generateCourse(seed) {
    const rng = new SeededRandom(seed);
    const course = new Course();

    const W = C.WIDTH;
    const H = C.HEIGHT;
    const M = C.COURSE_MARGIN;

    // Place tee near bottom-center
    course.tee.x = W / 2 + rng.range(-80, 80);
    course.tee.y = H - M - rng.range(0, 40);

    // Place 5 holes via rejection sampling
    const holes = [];
    let attempts = 0;
    while (holes.length < C.HOLE_COUNT && attempts < 1000) {
        const x = rng.range(M, W - M);
        const y = rng.range(M, H - M - 80);
        attempts++;

        // Check spacing from other holes
        let tooClose = false;
        for (const h of holes) {
            const dx = x - h.x;
            const dy = y - h.y;
            if (Math.sqrt(dx * dx + dy * dy) < C.HOLE_MIN_SPACING) {
                tooClose = true;
                break;
            }
        }
        // Check spacing from tee
        const dtx = x - course.tee.x;
        const dty = y - course.tee.y;
        if (Math.sqrt(dtx * dtx + dty * dty) < C.HOLE_MIN_SPACING * 0.8) {
            tooClose = true;
        }

        if (!tooClose) {
            holes.push({ x, y });
        }
    }

    // Calculate par per hole based on distance from tee + difficulty
    for (let i = 0; i < holes.length; i++) {
        const h = holes[i];
        const dx = h.x - course.tee.x;
        const dy = h.y - course.tee.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        let par = dist < 200 ? 2 : dist < 400 ? 3 : 4;
        course.holes.push(new Hole(h.x, h.y, i, par));
    }

    // Place obstacles between nearby hole pairs
    const obstacleTypes = [
        { type: ObstacleType.SAND, weight: 35 },
        { type: ObstacleType.WALL, weight: 30 },
        { type: ObstacleType.TREE, weight: 35 },
    ];

    const allPoints = [...holes, course.tee];

    for (let i = 0; i < holes.length; i++) {
        for (let j = i + 1; j < holes.length; j++) {
            const h1 = holes[i];
            const h2 = holes[j];
            const dx = h2.x - h1.x;
            const dy = h2.y - h1.y;
            const dist = Math.sqrt(dx * dx + dy * dy);

            if (dist > 500) continue; // too far apart

            const count = dist > 350 ? 3 : 2;
            for (let k = 0; k < count; k++) {
                const t = rng.range(0.25, 0.75);
                const perpX = -dy / dist;
                const perpY = dx / dist;
                const offset = rng.range(-60, 60);

                const ox = h1.x + dx * t + perpX * offset;
                const oy = h1.y + dy * t + perpY * offset;

                // Bounds check
                if (ox < M / 2 || ox > W - M / 2 || oy < M / 2 || oy > H - M / 2) continue;

                // Check distance from holes and tee
                let valid = true;
                for (const p of allPoints) {
                    const d = Math.sqrt((ox - p.x) ** 2 + (oy - p.y) ** 2);
                    if (d < C.OBSTACLE_MIN_DIST_FROM_HOLE) {
                        valid = false;
                        break;
                    }
                }
                if (!valid) continue;

                // Pick obstacle type by weighted random
                const roll = rng.random() * 100;
                let cumulative = 0;
                let chosenType = ObstacleType.TREE;
                for (const ot of obstacleTypes) {
                    cumulative += ot.weight;
                    if (roll < cumulative) {
                        chosenType = ot.type;
                        break;
                    }
                }

                // No sand bunkers near ocean edges
                if (chosenType === ObstacleType.SAND) {
                    const edgeMargin = M * 1.5;
                    if (ox < edgeMargin || ox > W - edgeMargin || oy < edgeMargin || oy > H - edgeMargin) {
                        continue;
                    }
                }

                // Check against all existing obstacles for overlap
                const newFootprint = _obstacleFootprint(chosenType, ox, oy);
                let tooCloseToConflict = false;
                for (const existing of course.obstacles) {
                    const exFootprint = _obstacleFootprint(existing.type, existing.x, existing.y, existing);
                    const ed = Math.sqrt((ox - existing.x) ** 2 + (oy - existing.y) ** 2);
                    const minSep = newFootprint + exFootprint + 10;
                    if (ed < minSep) {
                        tooCloseToConflict = true;
                        break;
                    }
                }
                if (tooCloseToConflict) continue;

                const obs = createObstacle(chosenType, ox, oy, rng);
                if (obs) course.obstacles.push(obs);
            }
        }
    }

    // Also place obstacles between tee and nearest holes
    const sortedByDist = [...holes].sort((a, b) => {
        const da = Math.sqrt((a.x - course.tee.x) ** 2 + (a.y - course.tee.y) ** 2);
        const db = Math.sqrt((b.x - course.tee.x) ** 2 + (b.y - course.tee.y) ** 2);
        return da - db;
    });
    for (let i = 0; i < Math.min(2, sortedByDist.length); i++) {
        const h = sortedByDist[i];
        const dx = h.x - course.tee.x;
        const dy = h.y - course.tee.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const t = rng.range(0.3, 0.7);
        const perpX = -dy / dist;
        const perpY = dx / dist;
        const offset = rng.range(-40, 40);

        const ox = course.tee.x + dx * t + perpX * offset;
        const oy = course.tee.y + dy * t + perpY * offset;

        if (ox > M / 2 && ox < W - M / 2 && oy > M / 2 && oy < H - M / 2) {
            let valid = true;
            for (const p of allPoints) {
                if (Math.sqrt((ox - p.x) ** 2 + (oy - p.y) ** 2) < C.OBSTACLE_MIN_DIST_FROM_TEE) {
                    valid = false;
                    break;
                }
            }
            if (valid) {
                const types = [ObstacleType.SAND, ObstacleType.WALL, ObstacleType.TREE];
                const chosenType = rng.pick(types);

                // No sand bunkers near ocean edges
                if (chosenType === ObstacleType.SAND) {
                    const edgeMargin = M * 1.5;
                    if (ox < edgeMargin || ox > W - edgeMargin || oy < edgeMargin || oy > H - edgeMargin) {
                        continue;
                    }
                }

                // Check against all existing obstacles for overlap
                const newFoot = _obstacleFootprint(chosenType, ox, oy);
                let tooCloseObs = false;
                for (const existing of course.obstacles) {
                    const exFoot = _obstacleFootprint(existing.type, existing.x, existing.y, existing);
                    const ed = Math.sqrt((ox - existing.x) ** 2 + (oy - existing.y) ** 2);
                    const minSep = newFoot + exFoot + 10;
                    if (ed < minSep) {
                        tooCloseObs = true;
                        break;
                    }
                }
                if (tooCloseObs) continue;

                const obs = createObstacle(chosenType, ox, oy, rng);
                if (obs) course.obstacles.push(obs);
            }
        }
    }

    // Update par for nearby obstacles
    for (const hole of course.holes) {
        let obstacleBonus = 0;
        for (const obs of course.obstacles) {
            const d = Math.sqrt((obs.x - hole.x) ** 2 + (obs.y - hole.y) ** 2);
            if (d < 120) {
                if (obs.type === ObstacleType.WALL) obstacleBonus += 0.5;
            }
        }
        hole.par = Math.min(5, hole.par + Math.floor(obstacleBonus));
    }

    course.par = course.holes.reduce((sum, h) => sum + h.par, 0);
    return course;
}

function createObstacle(type, x, y, rng) {
    switch (type) {
        case ObstacleType.WATER:
            return new Obstacle(type, x, y, {
                radius: rng.range(C.WATER_RADIUS * 0.7, C.WATER_RADIUS * 1.3),
            });
        case ObstacleType.SAND:
            return new Obstacle(type, x, y, {
                radius: rng.range(C.SAND_RADIUS * 0.5, C.SAND_RADIUS * 1.8),
            });
        case ObstacleType.WALL: {
            const angle = rng.range(0, Math.PI);
            const length = rng.range(C.WALL_LENGTH * 0.6, C.WALL_LENGTH * 1.4);
            return new Obstacle(type, x, y, {
                angle,
                length,
                thickness: C.WALL_THICKNESS,
                // Precompute wall endpoints
                x1: x - Math.cos(angle) * length / 2,
                y1: y - Math.sin(angle) * length / 2,
                x2: x + Math.cos(angle) * length / 2,
                y2: y + Math.sin(angle) * length / 2,
            });
        }
        case ObstacleType.TREE:
            return new Obstacle(type, x, y, {
                trunkRadius: rng.range(6, 10),
                canopyRadius: rng.range(C.TREE_CANOPY_RADIUS * 0.8, C.TREE_CANOPY_RADIUS * 1.2),
            });
        default:
            return null;
    }
}
