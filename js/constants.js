const C = {
    // Game coordinate space (used by physics/course gen)
    WIDTH: 1200,
    HEIGHT: 800,

    // Ball
    BALL_RADIUS: 6,
    BALL_FRICTION: 0.985,
    BALL_MIN_SPEED: 0.15,
    BALL_SINK_SPEED: 2.5,

    // Hole
    HOLE_RADIUS: 14,
    HOLE_MIN_SPACING: 180,
    HOLE_COUNT: 5,

    // Course generation
    COURSE_MARGIN: 100,
    OBSTACLE_MIN_DIST_FROM_HOLE: 50,
    OBSTACLE_MIN_DIST_FROM_TEE: 60,

    // Clubs
    DRIVER_POWER: 18,
    WEDGE_POWER: 12,
    PUTTER_POWER: 6,
    DRIVER_ARC_HEIGHT: 40,
    DRIVER_ARC_DURATION: 35,
    WEDGE_ARC_HEIGHT: 70,
    WEDGE_ARC_DURATION: 40,
    SAND_FRICTION: 0.95,

    // Obstacles
    WATER_RADIUS: 40,
    SAND_RADIUS: 35,
    WALL_LENGTH: 80,
    WALL_THICKNESS: 8,
    TREE_RADIUS: 18,
    TREE_CANOPY_RADIUS: 22,

    // 3D Camera
    CAM_LERP: 0.045,
    CAM_FOLLOW_HEIGHT: 450,
    CAM_FOLLOW_DIST: 350,
    CAM_OVERVIEW_HEIGHT: 750,
    CAM_OVERVIEW_DIST: 200,

    // 3D Rendering
    BALL_3D_RADIUS: 5,
    GROUND_COLOR: 0x4a8c3f,
    GROUND_DARK: 0x3d7a33,
    SKY_COLOR: 0x87ceeb,
    FOG_NEAR: 900,
    FOG_FAR: 1800,

    // Terrain features
    MOUND_HEIGHT: 8,
    MOUND_RADIUS: 60,
    BUNKER_DEPTH: 20,
    WATER_MERGE_MARGIN: 15,

    // Animation
    TRAIL_LENGTH: 18,
    TRAIL_FADE: 0.05,
    SINK_DURATION: 40,
    SPLASH_DURATION: 30,

    // UI timing (frames)
    HOLE_COMPLETE_DURATION: 110,

    // HUD
    CLUB_BTN_SIZE: 44,
    CLUB_BTN_GAP: 12,
};
