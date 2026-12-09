(function (global) {
  'use strict';

  const ReaperGame = (global.ReaperGame = global.ReaperGame || {});

  ReaperGame.CONFIG = {
    WIDTH: 1280,
    HEIGHT: 720,
    TILE_SIZE: 40,
    FIXED_DT: 1 / 60,
    MAX_FRAME_DT: 0.05,
    TITLE: 'HOLLOW REAPER',
    SUBTITLE: 'Descent of the Pale Scythe',
  };

  ReaperGame.STATE = {
    TITLE: 'title',
    PLAYING: 'playing',
    PAUSED: 'paused',
    DEAD: 'dead',
    VICTORY: 'victory',
  };

  ReaperGame.TILES = {
    EMPTY: 0,
    STONE: 1,
    BRICK: 2,
    PLATFORM: 3,
    SPIKE_UP: 4,
    SPIKE_DOWN: 5,
    GATE: 6,
  };

  ReaperGame.PALETTE = {
    bgDeep: '#06080e',
    bgMid: '#0d1322',
    bgFar: '#141c30',
    stoneDark: '#171d2e',
    stoneMid: '#232c44',
    stoneEdge: '#3e4d70',
    brickMid: '#29243b',
    brickEdge: '#4c436b',
    bone: '#ebe5d8',
    boneShadow: '#9e9588',
    cloakDark: '#0b0d14',
    cloakMid: '#181e2e',
    cloakTrim: '#34415e',
    scytheBlade: '#d9f2ff',
    scytheGlow: '#52f5d4',
    soulCyan: '#4ef2d2',
    soulDeep: '#1b8f84',
    wraithViolet: '#9e6bff',
    crimson: '#e84a5f',
    amber: '#f7a844',
    textLight: '#f0ece1',
    textMuted: '#98a3bd',
  };

  ReaperGame.PHYSICS = {
    GRAVITY: 1950,
    MAX_FALL_SPEED: 880,
    MOVE_SPEED: 340,
    GROUND_ACCEL: 3200,
    GROUND_DECEL: 3600,
    AIR_ACCEL: 2400,
    AIR_DECEL: 1400,
    JUMP_VEL: -675,
    JUMP_CUT_MULT: 0.45,
    COYOTE_TIME: 0.11,
    JUMP_BUFFER: 0.12,
    WALL_SLIDE_SPEED: 150,
    WALL_JUMP_VX: 390,
    WALL_JUMP_VY: -635,
    WALL_JUMP_LOCK: 0.13,
    DASH_SPEED: 790,
    DASH_DURATION: 0.16,
    DASH_COOLDOWN: 0.48,
    SLASH_DURATION: 0.16,
    SLASH_COOLDOWN: 0.27,
    SLASH_RANGE: 66,
    SLASH_ARC_WIDTH: 58,
    POGO_VEL: -600,
    INVULN_DURATION: 1.05,
    PLAYER_W: 26,
    PLAYER_H: 46,
    PLAYER_MAX_HP: 5,
    PLAYER_MAX_SOUL: 100,
    SOUL_PER_HIT: 15,
    HEAL_COST: 33,
    HEAL_CHANNEL_TIME: 0.72,
    CAST_COST: 33,
    CAST_SPEED: 740,
  };

  /**
   * Shared Input Helper signature passed to Player.update(dt, input, game):
   *   input.left, input.right, input.up, input.down (booleans)
   *   input.jumpHeld, input.jumpPressed, input.jumpReleased
   *   input.dashPressed
   *   input.attackPressed
   *   input.castPressed
   *   input.healHeld
   *   input.interactPressed
   *
   * Shared `game` object passed to update/render modules:
   *   game.state (ReaperGame.STATE)
   *   game.time (elapsed seconds)
   *   game.level (from ReaperGame.Level.createLevel())
   *   game.world (from ReaperGame.World.createWorld(level))
   *   game.player (from ReaperGame.Player.createPlayer(x, y))
   *   game.entities (from ReaperGame.Enemies.createEntities(level): { enemies, projectiles, urns, boss })
   *   game.camera ({ x, y, width, height, shakeX, shakeY })
   *   game.activePrompt (string | null)
   *   game.loreText (string | null)
   *   game.setState(newState)
   *   game.restartGame()
   */
})(window);
