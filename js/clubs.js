const ClubType = {
    DRIVER: 'driver',
    WEDGE: 'wedge',
    PUTTER: 'putter',
};

const Clubs = {
    [ClubType.DRIVER]: {
        name: 'Driver',
        type: ClubType.DRIVER,
        power: C.DRIVER_POWER,
        friction: C.BALL_FRICTION,
        color: '#e74c3c',
        icon: 'D',
        desc: 'Long distance, low arc',
        arcHeight: C.DRIVER_ARC_HEIGHT,
        arcDuration: C.DRIVER_ARC_DURATION,
    },
    [ClubType.WEDGE]: {
        name: 'Wedge',
        type: ClubType.WEDGE,
        power: C.WEDGE_POWER,
        friction: 0.96,
        color: '#f39c12',
        icon: 'W',
        desc: 'Arcs over obstacles, stops quick',
        arcHeight: C.WEDGE_ARC_HEIGHT,
        arcDuration: C.WEDGE_ARC_DURATION,
    },
    [ClubType.PUTTER]: {
        name: 'Putter',
        type: ClubType.PUTTER,
        power: C.PUTTER_POWER,
        friction: 0.975,
        color: '#3498db',
        icon: 'P',
        desc: 'Short and precise',
    },
};

const ClubOrder = [ClubType.DRIVER, ClubType.WEDGE, ClubType.PUTTER];
