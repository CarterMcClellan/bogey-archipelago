class Input {
    constructor(canvas, gameState) {
        this.canvas = canvas;
        this.gs = gameState;
        this.dragging = false;
        this.dragStart = { x: 0, y: 0 };
        this.dragCurrent = { x: 0, y: 0 };
        this.aimVector = { x: 0, y: 0 };  // game-space direction
        this.power = 0;  // 0-1

        this._onDown = this._onDown.bind(this);
        this._onMove = this._onMove.bind(this);
        this._onUp = this._onUp.bind(this);

        canvas.addEventListener('mousedown', this._onDown);
        canvas.addEventListener('mousemove', this._onMove);
        canvas.addEventListener('mouseup', this._onUp);
        canvas.addEventListener('touchstart', this._onDown, { passive: false });
        canvas.addEventListener('touchmove', this._onMove, { passive: false });
        canvas.addEventListener('touchend', this._onUp, { passive: false });
    }

    _getScreenPos(e) {
        let clientX, clientY;
        if (e.touches && e.touches.length > 0) {
            clientX = e.touches[0].clientX;
            clientY = e.touches[0].clientY;
        } else if (e.changedTouches && e.changedTouches.length > 0) {
            clientX = e.changedTouches[0].clientX;
            clientY = e.changedTouches[0].clientY;
        } else {
            clientX = e.clientX;
            clientY = e.clientY;
        }
        return { x: clientX, y: clientY };
    }

    // Raycast screen position to ground plane (y=0), returns game coords
    _screenToGround(screenX, screenY) {
        const rect = this.canvas.getBoundingClientRect();
        const ndcX = ((screenX - rect.left) / rect.width) * 2 - 1;
        const ndcY = -((screenY - rect.top) / rect.height) * 2 + 1;

        const raycaster = new THREE.Raycaster();
        const ndc = new THREE.Vector2(ndcX, ndcY);
        raycaster.setFromCamera(ndc, Renderer3D.camera);

        const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
        const worldPos = new THREE.Vector3();
        raycaster.ray.intersectPlane(plane, worldPos);

        if (!worldPos) return null;

        // Convert world → game coords
        return {
            x: worldPos.x + C.WIDTH / 2,
            y: worldPos.z + C.HEIGHT / 2,
        };
    }

    _getBallScreenPos() {
        const ballWorld = Renderer3D.g2w(this.gs.ball.x, this.gs.ball.y);
        ballWorld.y = C.BALL_3D_RADIUS;
        return Renderer3D.worldToScreen(ballWorld);
    }

    _onDown(e) {
        if (e.touches) e.preventDefault();
        if (this.gs.screen !== Screen.PLAYING) return;
        if (this.gs.ballMoving) return;

        const pos = this._getScreenPos(e);
        const ballScreen = this._getBallScreenPos();

        const dx = pos.x - ballScreen.x;
        const dy = pos.y - ballScreen.y;
        const dist = Math.sqrt(dx * dx + dy * dy);

        // Must click near the ball to start aiming (screen pixels)
        if (dist < 60) {
            this.dragging = true;
            this.dragStart.x = pos.x;
            this.dragStart.y = pos.y;
            this.dragCurrent.x = pos.x;
            this.dragCurrent.y = pos.y;
        }
    }

    _onMove(e) {
        if (e.touches) e.preventDefault();
        if (!this.dragging) return;

        const pos = this._getScreenPos(e);
        this.dragCurrent.x = pos.x;
        this.dragCurrent.y = pos.y;

        // Raycast both start and current to get game-space direction
        const startGround = this._screenToGround(this.dragStart.x, this.dragStart.y);
        const curGround = this._screenToGround(this.dragCurrent.x, this.dragCurrent.y);

        if (!startGround || !curGround) return;

        // Slingshot: aim opposite of drag
        const dx = startGround.x - curGround.x;
        const dy = startGround.y - curGround.y;
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (dist > 3) {
            this.aimVector.x = dx / dist;
            this.aimVector.y = dy / dist;
            // Power based on screen pixel distance for consistent feel
            const screenDx = this.dragStart.x - this.dragCurrent.x;
            const screenDy = this.dragStart.y - this.dragCurrent.y;
            const screenDist = Math.sqrt(screenDx * screenDx + screenDy * screenDy);
            this.power = Math.min(screenDist / 150, 1);
        } else {
            this.power = 0;
        }
    }

    _onUp(e) {
        if (e.touches) e.preventDefault();
        if (!this.dragging) return;
        this.dragging = false;

        if (this.power > 0.05) {
            this.gs.shoot(this.aimVector.x * this.power, this.aimVector.y * this.power);
        }

        this.power = 0;
        this.aimVector.x = 0;
        this.aimVector.y = 0;
    }
}
