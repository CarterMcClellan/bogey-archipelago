// Bogey Archipelago — Main game loop (3D)
(function () {
    // Init renderer
    Renderer3D.init();

    // Init UI
    UI.init();

    // Game state
    const gs = new GameState();
    window._gameState = gs; // for UI club buttons

    // Generate today's course
    const seed = getDailySeed();
    const course = generateCourse(seed);
    gs.init(course);
    gs.screen = Screen.TITLE;

    // Build 3D course
    Renderer3D.buildCourse(course);

    // Init animations
    Animations.init(Renderer3D.scene);

    // Init input (on Three.js canvas)
    const input = new Input(Renderer3D.renderer.domElement, gs);

    // Screen click handlers (for HTML overlay screens)
    document.getElementById('title-screen').addEventListener('click', () => {
        if (gs.screen === Screen.TITLE) {
            gs.screen = Screen.OVERVIEW;
            UI.showOverview(gs.course);
        }
    });

    document.getElementById('overview-screen').addEventListener('click', (e) => {
        if (gs.screen === Screen.OVERVIEW && e.target.id !== 'shuffle-btn') {
            gs.screen = Screen.PLAYING;
        }
    });

    document.getElementById('shuffle-btn').addEventListener('click', (e) => {
        e.stopPropagation();
        if (gs.screen !== Screen.OVERVIEW) return;
        const newSeed = Math.floor(Math.random() * 4294967296);
        const newCourse = generateCourse(newSeed);
        gs.init(newCourse);
        gs.screen = Screen.OVERVIEW;
        Renderer3D.buildCourse(newCourse);
        Animations.clear();
        UI.showOverview(newCourse);
    });

    document.getElementById('share-btn').addEventListener('click', (e) => {
        e.stopPropagation();
        const text = gs.getShareText();
        navigator.clipboard.writeText(text).then(() => {
            e.target.textContent = 'Copied!';
            setTimeout(() => { e.target.textContent = 'Share Score'; }, 2000);
        });
    });

    document.getElementById('again-btn').addEventListener('click', (e) => {
        e.stopPropagation();
        gs.course.reset();
        gs.init(gs.course);
        gs.screen = Screen.PLAYING;
        Animations.clear();
        Renderer3D.buildCourse(gs.course);
        UI.updateClubSelection(gs.selectedClub);
    });

    // 'R' key — random map regeneration for previewing
    // 'M' key — toggle music
    const musicBtn = document.getElementById('music-btn');
    function toggleMusic() {
        const on = Music.toggle();
        musicBtn.textContent = on ? '♪ ON' : '♪ OFF';
        musicBtn.classList.toggle('active', on);
    }
    musicBtn.addEventListener('click', toggleMusic);

    window.addEventListener('keydown', (e) => {
        if (e.key === 'r' || e.key === 'R') {
            const newSeed = Math.floor(Math.random() * 4294967296);
            const newCourse = generateCourse(newSeed);
            gs.init(newCourse);
            gs.screen = Screen.OVERVIEW;
            Renderer3D.buildCourse(newCourse);
            Animations.clear();
            UI.showOverview(newCourse);
        }
        if (e.key === 'm' || e.key === 'M') {
            toggleMusic();
        }
    });

    // Prevent scrolling on touch
    document.body.addEventListener('touchmove', e => e.preventDefault(), { passive: false });

    // Game loop
    let lastTime = performance.now();
    let gameTime = 0;

    function gameLoop(now) {
        const rawDt = (now - lastTime) / 16.667;
        const dt = Math.min(rawDt, 3);
        lastTime = now;
        gameTime = now / 1000;

        update(dt);
        render();
        requestAnimationFrame(gameLoop);
    }

    function update(dt) {
        // Detect screen changes
        if (gs.screen !== gs._prevScreen) {
            onScreenChange(gs._prevScreen, gs.screen);
            gs._prevScreen = gs.screen;
        }

        switch (gs.screen) {
            case Screen.PLAYING:
                Physics.update(gs, dt);
                UI.updateHUD(gs);
                break;

            case Screen.HOLE_COMPLETE:
                gs.screenTimer--;
                if (gs.screenTimer <= 0) {
                    gs.screen = Screen.PLAYING;
                }
                break;
        }

        // Update 3D
        Renderer3D.updateBall(gs);
        Renderer3D.updateFlags(gs);
        Renderer3D.updateAim(gs, input);
        Renderer3D.updateCamera(gs, dt);
        Renderer3D.updateWaterAnimation(gameTime);
        Animations.update(gs);
    }

    function onScreenChange(from, to) {
        UI.showScreen(to);

        if (to === Screen.OVERVIEW) {
            UI.showOverview(gs.course);
        }

        if (to === Screen.PLAYING && from === Screen.HOLE_COMPLETE) {
            // Continue playing after sinking a hole
        }

        if (to === Screen.PLAYING) {
            UI.updateClubSelection(gs.selectedClub);
            UI.updateHUD(gs);
        }

        if (to === Screen.HOLE_COMPLETE) {
            UI.showHoleComplete(gs);
        }

        if (to === Screen.ROUND_COMPLETE) {
            UI.showRoundComplete(gs);
        }
    }

    function render() {
        Renderer3D.render();
    }

    // Start
    requestAnimationFrame(gameLoop);
})();
