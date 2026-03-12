const Physics = {
    update(gs, dt) {
        if (!gs.ballMoving) return;

        const ball = gs.ball;

        // Arc (airborne — driver low arc, wedge high arc)
        if (gs.ballInAir) {
            const club = Clubs[gs.selectedClub];
            gs.arcProgress += dt;
            const duration = club.arcDuration;
            const t = gs.arcProgress / duration;

            if (t >= 1) {
                // Land
                ball.x = gs.arcEnd.x;
                ball.y = gs.arcEnd.y;
                // Driver keeps more speed on landing, wedge stops quicker
                const landingMult = gs.selectedClub === ClubType.DRIVER ? 0.35 : 0.15;
                ball.vx = gs.arcVx * club.power * landingMult;
                ball.vy = gs.arcVy * club.power * landingMult;
                gs.ballInAir = false;

                // Clamp to bounds
                ball.x = Math.max(C.BALL_RADIUS, Math.min(C.WIDTH - C.BALL_RADIUS, ball.x));
                ball.y = Math.max(C.BALL_RADIUS, Math.min(C.HEIGHT - C.BALL_RADIUS, ball.y));

                // Check if landed in water
                for (const obs of gs.course.obstacles) {
                    if (obs.type === ObstacleType.WATER) {
                        const wdx = ball.x - obs.x;
                        const wdy = ball.y - obs.y;
                        if (wdx * wdx + wdy * wdy < obs.radius * obs.radius * 0.9) {
                            Animations.startSplash(gs, ball.x, ball.y);
                            if (gs.lastSunkHole) {
                                ball.x = gs.lastSunkHole.x;
                                ball.y = gs.lastSunkHole.y;
                            } else {
                                ball.x = gs.course.tee.x;
                                ball.y = gs.course.tee.y;
                            }
                            ball.vx = 0;
                            ball.vy = 0;
                            gs.ballMoving = false;
                            gs.currentStrokes++;
                            gs.totalStrokes++;
                            return;
                        }
                    }
                }
            } else {
                // Parametric arc position
                ball.x = gs.arcStart.x + (gs.arcEnd.x - gs.arcStart.x) * t;
                ball.y = gs.arcStart.y + (gs.arcEnd.y - gs.arcStart.y) * t;
                // arcHeight stored on ball for rendering
                ball._arcZ = Math.sin(t * Math.PI) * club.arcHeight;

                // Tree collision during arc
                const arcTreeLists = [gs.course.obstacles];
                if (Renderer3D && Renderer3D.decorativeTrees) {
                    arcTreeLists.push(Renderer3D.decorativeTrees);
                }
                for (const list of arcTreeLists) {
                    for (const obs of list) {
                        if (obs.type !== ObstacleType.TREE) continue;
                        const tdx = ball.x - obs.x;
                        const tdy = ball.y - obs.y;
                        const tdist = Math.sqrt(tdx * tdx + tdy * tdy);
                        const tMinDist = (obs.canopyRadius || obs.trunkRadius) + C.BALL_RADIUS;
                        if (tdist < tMinDist && tdist > 0) {
                            // Hit a tree mid-air — stop arc, bounce off
                            gs.ballInAir = false;
                            ball._arcZ = 0;
                            const tnx = tdx / tdist;
                            const tny = tdy / tdist;
                            ball.x = obs.x + tnx * tMinDist;
                            ball.y = obs.y + tny * tMinDist;
                            const speed = Math.sqrt(gs.arcVx * gs.arcVx + gs.arcVy * gs.arcVy) * club.power * 0.3;
                            ball.vx = tnx * speed;
                            ball.vy = tny * speed;
                            return;
                        }
                    }
                }
            }
            return;
        }

        // Normal ground physics
        const club = Clubs[gs.selectedClub];

        // Check sand zones for extra friction
        let friction = club.friction;
        for (const obs of gs.course.obstacles) {
            if (obs.type === ObstacleType.SAND) {
                const dx = ball.x - obs.x;
                const dy = ball.y - obs.y;
                if (dx * dx + dy * dy < obs.radius * obs.radius) {
                    friction = C.SAND_FRICTION;
                    break;
                }
            }
        }

        // Apply friction
        ball.vx *= friction;
        ball.vy *= friction;

        // Move
        const prevX = ball.x, prevY = ball.y;
        ball.x += ball.vx * dt;
        ball.y += ball.vy * dt;

        // Terrain slope collision (bounce off cliffs)
        if (Renderer3D && Renderer3D.heightData) {
            const curH = Renderer3D.getTerrainHeight(ball.x, ball.y);
            const oldH = Renderer3D.getTerrainHeight(prevX, prevY);
            const rise = curH - oldH;

            if (rise > 3) {
                // Too steep — push back and bounce off slope
                ball.x = prevX;
                ball.y = prevY;

                // Compute terrain gradient for bounce direction
                const eps = 3;
                const gx = Renderer3D.getTerrainHeight(ball.x + eps, ball.y) - Renderer3D.getTerrainHeight(ball.x - eps, ball.y);
                const gy = Renderer3D.getTerrainHeight(ball.x, ball.y + eps) - Renderer3D.getTerrainHeight(ball.x, ball.y - eps);
                const gLen = Math.sqrt(gx * gx + gy * gy);

                if (gLen > 0) {
                    const nx = -gx / gLen;
                    const ny = -gy / gLen;
                    const dot = ball.vx * nx + ball.vy * ny;
                    if (dot < 0) {
                        ball.vx -= 2 * dot * nx;
                        ball.vy -= 2 * dot * ny;
                    }
                }
                ball.vx *= 0.5;
                ball.vy *= 0.5;
            }
        }

        // Wall collisions (obstacle walls)
        for (const obs of gs.course.obstacles) {
            if (obs.type === ObstacleType.WALL) {
                this._wallCollision(ball, obs);
            }
        }

        // Tree collisions (course obstacles + decorative trees)
        const treeLists = [gs.course.obstacles];
        if (Renderer3D && Renderer3D.decorativeTrees) {
            treeLists.push(Renderer3D.decorativeTrees);
        }
        for (const list of treeLists) {
            for (const obs of list) {
                if (obs.type !== ObstacleType.TREE) continue;
                const dx = ball.x - obs.x;
                const dy = ball.y - obs.y;
                const dist = Math.sqrt(dx * dx + dy * dy);
                const minDist = (obs.canopyRadius || obs.trunkRadius) + C.BALL_RADIUS;
                if (dist < minDist && dist > 0) {
                    const nx = dx / dist;
                    const ny = dy / dist;
                    ball.x = obs.x + nx * minDist;
                    ball.y = obs.y + ny * minDist;
                    const dot = ball.vx * nx + ball.vy * ny;
                    ball.vx -= 2 * dot * nx;
                    ball.vy -= 2 * dot * ny;
                    ball.vx *= 0.6;
                    ball.vy *= 0.6;
                }
            }
        }

        // Water hazard (obstacle circles + terrain below water level)
        let inWater = false;

        // Check water obstacle circles
        for (const obs of gs.course.obstacles) {
            if (obs.type === ObstacleType.WATER) {
                const dx = ball.x - obs.x;
                const dy = ball.y - obs.y;
                if (dx * dx + dy * dy < obs.radius * obs.radius * 0.9) {
                    inWater = true;
                    break;
                }
            }
        }

        // Check if terrain height is at/below water level (off the island)
        if (!inWater && Renderer3D && Renderer3D.heightData) {
            const terrH = Renderer3D.getTerrainHeight(ball.x, ball.y);
            if (terrH <= -3) {
                inWater = true;
            }
        }

        // Also treat out-of-bounds as water
        if (!inWater) {
            if (ball.x < C.BALL_RADIUS || ball.x > C.WIDTH - C.BALL_RADIUS ||
                ball.y < C.BALL_RADIUS || ball.y > C.HEIGHT - C.BALL_RADIUS) {
                inWater = true;
            }
        }

        if (inWater) {
            Animations.startSplash(gs, ball.x, ball.y);
            if (gs.lastSunkHole) {
                ball.x = gs.lastSunkHole.x;
                ball.y = gs.lastSunkHole.y;
            } else {
                ball.x = gs.course.tee.x;
                ball.y = gs.course.tee.y;
            }
            ball.vx = 0;
            ball.vy = 0;
            gs.ballMoving = false;
            gs.currentStrokes++;
            gs.totalStrokes++;
            return;
        }

        // Check hole sinking
        const speed = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
        for (const hole of gs.course.holes) {
            if (hole.sunk) continue;
            const dx = ball.x - hole.x;
            const dy = ball.y - hole.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist < C.HOLE_RADIUS && speed < C.BALL_SINK_SPEED) {
                // Sink!
                Animations.startSink(gs, hole.x, hole.y);
                gs.sinkHole(hole);
                return;
            }
        }

        // Stop if slow enough
        if (speed < C.BALL_MIN_SPEED) {
            ball.vx = 0;
            ball.vy = 0;
            gs.ballMoving = false;
        }
    },

    _wallCollision(ball, wall) {
        // Line segment collision
        const wx = wall.x2 - wall.x1;
        const wy = wall.y2 - wall.y1;
        const wLen = Math.sqrt(wx * wx + wy * wy);
        if (wLen === 0) return;

        const nx = -wy / wLen;  // normal
        const ny = wx / wLen;

        // Distance from ball to line
        const dx = ball.x - wall.x1;
        const dy = ball.y - wall.y1;
        const dist = dx * nx + dy * ny;

        // Project onto line to check if within segment
        const proj = (dx * wx + dy * wy) / (wLen * wLen);

        if (proj >= -0.1 && proj <= 1.1 && Math.abs(dist) < C.BALL_RADIUS + wall.thickness / 2) {
            // Reflect velocity
            const dot = ball.vx * nx + ball.vy * ny;
            ball.vx -= 2 * dot * nx;
            ball.vy -= 2 * dot * ny;
            ball.vx *= 0.75;
            ball.vy *= 0.75;

            // Push out
            const sign = dist >= 0 ? 1 : -1;
            ball.x = wall.x1 + wx * Math.max(0, Math.min(1, proj)) + nx * sign * (C.BALL_RADIUS + wall.thickness / 2 + 1);
            ball.y = wall.y1 + wy * Math.max(0, Math.min(1, proj)) + ny * sign * (C.BALL_RADIUS + wall.thickness / 2 + 1);
        }
    },
};
