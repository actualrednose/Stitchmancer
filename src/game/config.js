/** Convert a hex string like '#4ade80' to a Phaser-friendly integer 0x4ade80. */
export function hexToInt(hex) {
  return parseInt(hex.replace('#', ''), 16);
}

export const CONFIG = {
  GAME_WIDTH: 1280,
  GAME_HEIGHT: 720,
  BACKGROUND_COLOR: '#0a0a0c',
  ROOM: { WIDTH: 1280, HEIGHT: 720, WALL_THICKNESS: 32, DOOR_WIDTH: 96 },
  PLAYER: {
    SIZE: 56, MOVE_SPEED: 300, AIM_LINE_LENGTH: 90, DOOR_TRIGGER_PADDING: 8,
    MAX_HP: 100, INVULN_AFTER_HIT: 600, KNOCKBACK: 220,
    ATTACK_DAMAGE: 18, ATTACK_RANGE: 90, ATTACK_ARC: Math.PI / 2.2,
    ATTACK_COOLDOWN: 760, ATTACK_DURATION: 180,
  },
  CRAWLER: { SIZE: 40, MOVE_SPEED: 90, MAX_HP: 30, CONTACT_DAMAGE: 12, KNOCKBACK: 200, SPAWN_PER_ROOM: { MIN: 2, MAX: 4 }, DROP_CHANCE: 0.5 },
  SHAMBLER: {
    SIZE: 36,               // visual hitbox size
    MOVE_SPEED: 70,         // zig-zag approach speed
    MAX_HP: 35,
    CONTACT_DAMAGE: 15,
    KNOCKBACK: 220,
    LEAP_RANGE: 180,        // distance at which it leaps
    LEAP_SPEED: 520,        // leap velocity
    LEAP_DURATION: 400,     // ms the leap lasts
    LEAP_COOLDOWN: 1200,    // ms after leap before it can move again
    ZIGZAG_INTERVAL: 600,   // ms between zig-zag direction changes
    ZIGZAG_AMPLITUDE: 0.8,  // how much sideways movement (0=none, 1=full perpendicular)
    SPRITE_SCALE: 1.8,      // 18x36 sprite * 1.8 = 32x65 rendered
    WALK_LEAN: {
      MAX_DEG: 12,          // max lean angle in degrees (±12° into movement direction)
      SMOOTH: 0.12,         // exponential smoothing factor (0=instant, 1=never move)
    },
  },
  GAOLMAN: {
    SIZE: 36,
    MOVE_SPEED: 110,            // slower than Shade (160), faster than Shambler (70)
    MAX_HP: 30,                 // sturdier than Shade (22), squishier than Shambler (35)
    CONTACT_DAMAGE: 0,          // no contact damage — only damages with bone throws
    KNOCKBACK: 200,
    PREFERRED_DISTANCE: 320,    // tries to keep solid distance from the player
    STRAFE_JITTER: 0.5,         // perpendicular evasion strength
    STRAFE_CHANGE_INTERVAL: 700,// ms between strafe direction flips
    THROW_COOLDOWN: 1700,       // ms between bone throws
    PROJECTILE_DAMAGE: 12,
    PROJECTILE_SPEED: 300,
    PROJECTILE_LIFETIME: 1800,
    PROJECTILE_ROTATION_SPEED: 720,  // deg/sec — bone spins as it flies
    SPRITE_SCALE: 2,            // Gaolman.png base size * 2
    SPAWN_WEIGHT: 0.15,         // base chance to spawn instead of crawler
  },
  ROTRAT: {
    SIZE: 28,                   // visual hitbox size (smaller than other enemies)
    MOVE_SPEED: 200,            // 
    MAX_HP: 18,                 // 50% of Shambler HP (35 * 0.5, rounded)
    CONTACT_DAMAGE: 8,          // 50% of Shambler damage (15 * 0.5, rounded)
    KNOCKBACK: 220,             // same as Shambler
    SPRITE_SCALE: 1.5,          // 36x18 sprite * 1.5 = 54x27 rendered
    SPAWN_WEIGHT: 0.15,         // base chance to spawn instead of crawler
  },
  TORMENTOR: {
    SIZE: 36,                   // visual hitbox size (same as Shambler/Gaolman)
    MOVE_SPEED: 150,             //
    MAX_HP: 40,                 // tanky (more than Shambler's 35)
    CONTACT_DAMAGE: 0,          // no contact damage — only damages with the whip
    KNOCKBACK: 200,
    SPRITE_SCALE: 2,            // 18x36 sprite * 2 = 36x72 rendered
    SPAWN_WEIGHT: 0.10,         // rarer than other enemies
    // Whip anchor: offset from sprite center (in source pixels) where the
    // whip attaches. Red dot is at (13, 23) in the 18×36 sprite; center is
    // (9, 18), so offset is (4, 5). Scaled by SPRITE_SCALE at runtime.
    WHIP_ANCHOR_DX: 4,          // source pixels from center
    WHIP_ANCHOR_DY: 5,
    WHIP_SEGMENTS: 8,           // number of chain segments
    WHIP_SEGMENT_LENGTH: 14,    // px between segments (total reach ~112px)
    WHIP_DRAG: 0.92,            // verlet velocity retention (lower = stiffer)
    WHIP_WIDTH: 3,              // line width for rendering
    WHIP_COLOR: 0x92400e,       // dark brown leather
    WHIP_TIP_COLOR: 0xb45309,   // lighter tip
    ATTACK_RANGE: 220,          // distance at which the Tormentor attacks
    TELEGRAPH_DURATION: 500,    // ms to draw back the whip before striking
    STRIKE_DURATION: 180,       // ms the whip extends toward the player
    STRIKE_REACH: 300,          // px the whip tip travels during a strike
    STRIKE_DAMAGE: 28,          // heavy damage
    RECOVERY_DURATION: 900,     // ms after a strike before resuming chase
  },
  MAIDEN: {
    SIZE: 54,                   // 1.5x the standard enemy size (36 * 1.5)
    MOVE_SPEED: 45,             // very slow — carries heavy maces
    MAX_HP: 55,                 // very tanky
    CONTACT_DAMAGE: 0,          // no contact damage — only damages with spinning maces
    KNOCKBACK: 200,
    SPRITE_SCALE: 2,            // 27x54 sprite * 2 = 54x108 rendered (1.5x Gaolman's 36x72)
    SPAWN_WEIGHT: 0.08,         // rare
    // Shoulder anchors: offset from sprite center (in source pixels) where
    // the maces attach. Red dots are at (6, 25) and (19, 25) in the 27×54
    // sprite; center is (13.5, 27), so offsets are (-7.5, -2) and (5.5, -2).
    // Scaled by SPRITE_SCALE at runtime. Flipped horizontally with the sprite.
    LEFT_SHOULDER_DX: -7.5,     // source pixels from center
    LEFT_SHOULDER_DY: -2,
    RIGHT_SHOULDER_DX: 5.5,
    RIGHT_SHOULDER_DY: -2,
    // Flail (Maiden_Flail.png): 9×19 sprite. The dark connection dot is at
    // (4, 0) — top center. The mace is rigidly attached to the shoulder
    // (no rope/chain) and orbits at SPIN_RADIUS during spin.
    FLAIL_SCALE: 3,             // 9x19 * 2 = 18x38 rendered
    FLAIL_CONNECT_DX: 4,        // connection dot in source pixels (top center)
    FLAIL_CONNECT_DY: 0,
    SPIN_RADIUS: 65,            // px from shoulder that the mace orbits during spin
    SPIN_SPEED: 9,              // rad/sec — full rotation every ~0.7s
    SPIN_DURATION: 2000,        // ms the maces spin (per the spec)
    SPIN_DAMAGE: 16,            // damage per mace hit during spin
    SPIN_HIT_COOLDOWN: 300,     // ms between damage ticks per mace (per mace)
    COOLDOWN_DURATION: 1500,    // ms after spinning before she can spin again
    ATTACK_RANGE: 220,          // distance at which she starts spinning
  },
  SHADE: { SIZE: 36, MOVE_SPEED: 160, MAX_HP: 22, CONTACT_DAMAGE: 8, KNOCKBACK: 240, PROJECTILE_DAMAGE: 10, PROJECTILE_SPEED: 320, PROJECTILE_LIFETIME: 1800, SHOOT_COOLDOWN: 1500, PREFERRED_DISTANCE: 280, STRAFE_JITTER: 0.4, SPAWN_WEIGHT: 0.4 },
  WEB_SHOT: { SIZE: 14, SPEED: 560, DAMAGE: 14, LIFETIME: 900, COOLDOWN: 480, SLOW_FACTOR: 0.4, SLOW_DURATION: 1800 },
  BOSS: { SIZE: 80, MAX_HP: 600, CONTACT_DAMAGE: 20, KNOCKBACK_RESIST: 0.15, MOVE_SPEED: 60, ATTACK_INTERVAL: 2200, ATTACK_INTERVAL_PHASE_2: 1800, ATTACK_INTERVAL_PHASE_3: 1400, TELEGRAPH_DURATION: 600, CHARGE_SPEED: 620, CHARGE_DURATION: 700, SPIT_PROJECTILE_COUNT: 8, SPIT_PROJECTILE_SPEED: 280, SPIT_PROJECTILE_DAMAGE: 14, SPIT_PROJECTILE_LIFETIME: 2000, SUMMON_COUNT: 2, SUMMON_INTERVAL: 5, PHASE_THRESHOLDS: [0.66, 0.33], GUARANTEED_DROP: true },
  FIREBALL: { SIZE: 18, SPEED: 480, DAMAGE: 32, LIFETIME: 1400, COOLDOWN: 620, EXPLOSION_RADIUS: 4 },
  BONE_THROW: {
    SIZE: 18, SPEED: 380, DAMAGE: 18, LIFETIME: 1600, COOLDOWN: 900,
    ROTATION_SPEED: 720,  // deg/sec — bone spins as it flies (same as Gaolman's)
  },
  PLAYER_MACE: {
    // Player's spinning mace ability (Maiden Arm graft)
    SPIN_RADIUS: 60,            // px from player center that the mace orbits
    SPIN_SPEED: 12,             // rad/sec — faster than the Maiden enemy's
    SPIN_DURATION: 1500,        // ms the mace spins when triggered
    COOLDOWN: 2400,             // ms between spins (doubled from 1200)
    DAMAGE: 20,                 // damage per mace hit
    HIT_COOLDOWN: 250,          // ms between damage ticks per enemy
    SCALE: 1.5,                 // mace sprite scale (maiden_flail is 9x19)
  },
  FEAR: {
    CHANCE: 0.20,               // 20% chance on melee hit (Maiden Head)
    DURATION: 2000,             // 2 seconds
    SPEED_MULT: 1.0,            // feared enemies move at normal speed (just reversed)
    TINT: 0xa855f7,             // purple tint applied to feared enemies
  },
  THORNS: {
    DAMAGE: 9,                  // damage reflected to enemies on contact (Maiden Leg)
  },
  ENRAGE: {
    // Tormentor Head: getting hit increases damage by 25% for 3s
    DAMAGE_MULT: 1.25,          // multiplicative with attackDamageMult
    DURATION: 3000,             // 3 seconds
    FLASH_COLOR: 0xef4444,      // red flash on the player while enraged
  },
  BLOODLUST: {
    // Tormentor Leg: +50% speed after killing a monster for 5s
    SPEED_MULT: 1.5,            // multiplicative with moveSpeedMult
    DURATION: 5000,             // 5 seconds
  },
  PLAYER_WHIP: {
    // Tormentor Arm: whip attack (verlet chain, like the Tormentor enemy)
    SEGMENTS: 8,                // number of chain segments
    SEGMENT_LENGTH: 14,         // px between segments (total reach ~112px)
    DRAG: 0.92,                 // verlet velocity retention
    WIDTH: 3,                   // line width for rendering
    COLOR: 0x92400e,            // dark brown leather
    TIP_COLOR: 0xb45309,        // lighter tip
    TELEGRAPH_DURATION: 500,    // ms to draw back the whip before striking
    STRIKE_DURATION: 180,       // ms the whip extends toward the player
    STRIKE_REACH: 180,          // px the whip tip travels during a strike
    DAMAGE: 28,                 // heavy damage
    COOLDOWN: 1100,             // ms between strikes
    // Anchor: offset from player sprite center (in source pixels) where the
    // whip attaches. The player sprite is 18×18; center is (9, 9). The whip
    // attaches at the right side of the torso (offset 5, 2 from center).
    ANCHOR_DX: 5,
    ANCHOR_DY: 2,
  },
  TRAP: {
    DAMAGE: 10,           // damage per tick
    COOLDOWN: 800,        // ms between damage ticks while standing on trap
    COLOR: 0xfb923c,      // orange hazard color
    EDGE_COLOR: 0x7c2d12,
  },
  GRAFT: { PICKUP_RADIUS: 50, PICKUP_SIZE: 32 },
  ENEMY_WALK: {
    MAX_ANGLE_DEG: 20,     // max rotation in degrees (±20° back and forth)
    CYCLE_SPEED: 8,        // base rad/sec of walk cycle at base move speed
    MIN_MOVE_SPEED: 10,    // below this speed, treat as not moving
    DAMP: 0.85,            // rotation decay per frame when not moving
    SPEED_CAP: 2,          // max multiplier on cycle speed (caps knockback/leap wobble)
  },
  FLOOR: { MIN_ROOMS: 7, MAX_ROOMS: 14, ROOMS_PER_FLOOR: 2, BOSS_ROOM_MIN_DISTANCE: 3, ROOM_TYPE_WEIGHTS: { ENEMY: 3, EMPTY: 2, TREASURE: 1 } },
  FLOOR_THEMES: ['Gaol'],  // will grow: 'Gaol', 'Catacombs', 'Forge', etc.
  POTION: { SIZE: 28, HEAL_AMOUNT: 40, PICKUP_RADIUS: 50 },
  JUICE: {
    SCREEN_SHAKE: { PLAYER_HIT: { duration: 200, intensity: 8 }, BOSS_CHARGE: { duration: 250, intensity: 6 }, BOSS_DEATH: { duration: 800, intensity: 30 }, PLAYER_DEATH: { duration: 700, intensity: 25 }, MELEE_HIT: { duration: 80, intensity: 3 } },
    HIT_STOP: { MELEE_KILL: 60, BOSS_CHARGE: 100, BOSS_DEATH: 200 },
    PARTICLES: { ENEMY_DEATH: { count: 12, speed: 220, size: 6, duration: 450 }, GRAFT_PICKUP: { count: 14, speed: 160, size: 5, duration: 500 }, POTION_PICKUP: { count: 10, speed: 140, size: 5, duration: 450 }, PROJECTILE_HIT: { count: 6, speed: 120, size: 4, duration: 250 }, BOSS_DEATH: { count: 30, speed: 320, size: 8, duration: 800 } },
  },
  MINIMAP: { X: 16, Y: 90, CELL: 22, GAP: 4, COLOR_HIDDEN: '#27272a', COLOR_VISITED: '#71717a', COLOR_CURRENT: '#a78bfa', COLOR_BOSS: '#dc2626', COLOR_START: '#4ade80' },
  COLORS: {
    BG: '#0a0a0c', FLOOR: '#1a1a20', WALL: '#3f3f46', WALL_EDGE: '#52525b',
    PLAYER: '#4ade80', PLAYER_AIM: '#fde047', PLAYER_HIT: '#fca5a5', ATTACK: '#fef08a',
    CRAWLER: '#f87171', CRAWLER_HIT: '#fecaca', SHAMBLER: '#aab799', SHAMBLER_HIT: '#d4dbc8', SHADE: '#a78bfa', SHADE_HIT: '#ddd6fe', GAOLMAN: '#d4d4d8', GAOLMAN_HIT: '#ffffff', ROTRAT: '#a16207', ROTRAT_HIT: '#fde68a', TORMENTOR: '#7c2d12', TORMENTOR_HIT: '#fca5a5', MAIDEN: '#831843', MAIDEN_HIT: '#fbcfe8',
    SHADOW_BOLT: '#7c3aed', FIREBALL: '#fb923c', WEB_SHOT: '#cbd5e1', BONE: '#e4e4e7', POTION: '#22c55e',
    LOCKED_DOOR: '#dc2626', PICKUP: '#facc15', PICKUP_ARM: '#facc15',
    ACCENT: '#a78bfa', TEXT: '#e4e4e7', MUTED: '#71717a',
    GAOLMAN_GRAFT: '#60a5fa',  // blue tint for Gaolman grafts on player body
    ROTRAT_GRAFT: '#a16207',   // brown tint for RotRat grafts on player body
    MAIDEN_GRAFT: '#831843',   // dark pink tint for Maiden grafts on player body
    TORMENTOR_GRAFT: '#7c2d12', // dark red-brown tint for Tormentor grafts on player body
  },
  CONTROLS: [
    'WASD — move     |     Mouse — aim     |     Q — left arm     |     E — right arm',
    'G — graft to slot     |     F — graft to other arm',
    'Shift — leap (left leg)     |     Ctrl — leap (right leg)     |     H — consume graft (Shambler Head)',
    'Esc — pause     |     R — restart (after death/boss)',
    '',
    'Arms: fireballs, web shots, bone throws. Legs: speed, HP, leaping, trap resistance.',
    'Heads: damage, defense, attack range, graft-consuming. Kill enemies to claim their parts.',
    'Enemy rooms lock until cleared. Treasure rooms contain health potions.',
    'Find the boss room (red door frame) and defeat The Maw to complete the floor.',
  ],
};
