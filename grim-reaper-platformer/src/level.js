(function (global) {
  'use strict';

  const ReaperGame = (global.ReaperGame = global.ReaperGame || {});
  const { TILES, CONFIG, PALETTE } = ReaperGame;

  /**
   * Builds the 140x32 interconnected 3-zone level:
   *   Zone 1 (Cols  0 - 42): Forsaken Crypt
   *   Zone 2 (Cols 43 - 95): Bone Catacombs
   *   Zone 3 (Cols 96 - 139): Sanctum of the Fallen Warden
   *
   * Coordinate conventions:
   *   - playerSpawn: top-left { x, y } for PHYSICS.PLAYER_W x PLAYER_H (26x46)
   *   - shrines, loreTablets, urns, bossSpawn: bottom-center { x, y } on floor surface
   *   - enemySpawns: bottom-center { type, x, y } for ground enemies ('crawler', 'knight'),
   *                  center { type, x, y } for hovering enemies ('wisp')
   *   - lanterns: ceiling anchor { x, y, chainLen, color }
   */
  function createLevel() {
    const cols = 140;
    const rows = 32;
    const tileSize = CONFIG.TILE_SIZE || 40;
    const width = cols * tileSize;
    const height = rows * tileSize;

    // Initialize empty grid[row][col]
    const grid = Array.from({ length: rows }, () =>
      new Array(cols).fill(TILES.EMPTY)
    );

    function fillRect(c1, r1, c2, r2, tile) {
      const minC = Math.max(0, c1);
      const maxC = Math.min(cols - 1, c2);
      const minR = Math.max(0, r1);
      const maxR = Math.min(rows - 1, r2);
      for (let r = minR; r <= maxR; r++) {
        for (let c = minC; c <= maxC; c++) {
          grid[r][c] = tile;
        }
      }
    }

    function setTile(c, r, tile) {
      if (c >= 0 && c < cols && r >= 0 && r < rows) {
        grid[r][c] = tile;
      }
    }

    // Helper: bottom-center point on top of floor row `r`, centered in col `c`
    function floorPoint(c, r) {
      return { x: c * tileSize + tileSize * 0.5, y: r * tileSize };
    }

    // -------------------------------------------------------------------------
    // OUTER BOUNDARIES
    // -------------------------------------------------------------------------
    fillRect(0, 0, cols - 1, 1, TILES.STONE);        // Top cap
    fillRect(0, 30, cols - 1, 31, TILES.STONE);     // Bottom bedrock
    fillRect(0, 0, 1, rows - 1, TILES.STONE);       // Left boundary wall
    fillRect(138, 0, 139, rows - 1, TILES.STONE);   // Right boundary wall

    // =========================================================================
    // ZONE 1: FORSAKEN CRYPT (Cols 0 - 42)
    // =========================================================================
    // Ceilings with vaulted crypt arches
    fillRect(2, 2, 13, 11, TILES.STONE);
    fillRect(8, 9, 13, 11, TILES.EMPTY);            // Vaulted alcove above urns
    fillRect(2, 10, 4, 11, TILES.BRICK);            // Arch trim
    fillRect(14, 2, 42, 8, TILES.STONE);
    fillRect(14, 8, 42, 8, TILES.BRICK);            // Brick frieze
    // Decorative crypt rib columns on ceiling
    fillRect(21, 9, 22, 10, TILES.BRICK);
    fillRect(32, 9, 33, 10, TILES.BRICK);
    fillRect(41, 9, 42, 13, TILES.BRICK);           // Zone 1 -> Zone 2 arch header

    // Starting chamber floor (cols 2..13 at row 25)
    fillRect(2, 25, 13, 29, TILES.STONE);
    fillRect(2, 25, 13, 25, TILES.BRICK);

    // Safe 2-tile step-up (cols 14..16 at row 23) -> 80px jump
    fillRect(14, 23, 16, 29, TILES.STONE);
    fillRect(14, 23, 16, 23, TILES.BRICK);

    // Lower Crypt Crawler hall (cols 17..22 at row 25) with one-way platform
    fillRect(17, 25, 22, 29, TILES.STONE);
    fillRect(18, 23, 20, 23, TILES.PLATFORM);       // 2 tiles above row 25

    // Raised plinth before spike pit (cols 23..25 at row 23)
    fillRect(23, 23, 25, 29, TILES.STONE);
    fillRect(23, 23, 25, 23, TILES.BRICK);

    // Spike pit (cols 26..31: floor at row 26, spikes at row 25)
    // Overhead platforms at row 22 (1 tile up from row 23, 1 tile gaps) + pogoable spikes
    fillRect(26, 26, 31, 29, TILES.STONE);
    fillRect(26, 25, 31, 25, TILES.SPIKE_UP);
    fillRect(27, 22, 28, 22, TILES.PLATFORM);
    fillRect(30, 22, 31, 22, TILES.PLATFORM);

    // Post-pit landing & second crawler (cols 32..36 at row 23)
    fillRect(32, 23, 36, 29, TILES.STONE);
    fillRect(32, 23, 36, 23, TILES.BRICK);

    // Transition chamber into Zone 2 (cols 37..42 at row 25)
    fillRect(37, 25, 42, 29, TILES.STONE);
    fillRect(38, 23, 40, 23, TILES.PLATFORM);

    // =========================================================================
    // ZONE 2: BONE CATACOMBS (Cols 43 - 95)
    // =========================================================================
    // Entrance hall (cols 43..47)
    fillRect(43, 2, 45, 8, TILES.STONE);
    fillRect(43, 25, 52, 29, TILES.STONE);
    fillRect(43, 25, 52, 25, TILES.BRICK);

    // Wall-Jump Shaft #1 (cols 48..53)
    // Ceiling rises high to row 3 across cols 46..79
    fillRect(46, 2, 79, 3, TILES.STONE);
    // Left shaft wall: col 48 from row 4..21 (connects to ceiling, leaves rows 22..24 open entry!)
    fillRect(48, 4, 48, 21, TILES.BRICK);
    // Right shaft wall: col 53 from row 11..29
    fillRect(53, 11, 53, 29, TILES.BRICK);
    // Staggered bone platforms inside 4-tile shaft (cols 49..52) every 2 rows
    // Works with alternating wall-jumps OR standard 2-tile platform hops
    fillRect(49, 23, 50, 23, TILES.PLATFORM);
    fillRect(51, 21, 52, 21, TILES.PLATFORM);
    fillRect(49, 19, 50, 19, TILES.PLATFORM);
    fillRect(51, 17, 52, 17, TILES.PLATFORM);
    fillRect(49, 15, 50, 15, TILES.PLATFORM);
    fillRect(51, 13, 52, 13, TILES.PLATFORM);

    // Upper Bone Gallery (cols 53..71, floor at row 11)
    fillRect(54, 11, 59, 29, TILES.STONE);
    fillRect(53, 11, 59, 11, TILES.BRICK);

    // Pogo Spike Corridor #1 (cols 60..65: floor row 13, spikes row 12)
    // Overhead bone platforms at row 10 (1 tile up, 1 tile gaps) + pogo path
    fillRect(60, 13, 65, 29, TILES.STONE);
    fillRect(60, 12, 65, 12, TILES.SPIKE_UP);
    fillRect(61, 10, 62, 10, TILES.PLATFORM);
    fillRect(64, 10, 65, 10, TILES.PLATFORM);
    // Ceiling spike accents high enough to never interfere (row 4)
    setTile(62, 4, TILES.SPIKE_DOWN);
    setTile(63, 4, TILES.SPIKE_DOWN);

    // Lore Tablet #2 landing (cols 66..71, floor at row 11)
    fillRect(66, 11, 71, 29, TILES.STONE);
    fillRect(66, 11, 71, 11, TILES.BRICK);

    // Vertical Descent Shaft (cols 72..78, open from row 4 down to floor row 25)
    fillRect(72, 25, 81, 29, TILES.STONE);
    fillRect(72, 25, 81, 25, TILES.BRICK);
    fillRect(79, 4, 79, 20, TILES.BRICK);            // Right wall of shaft (4-tile exit below)
    // Zigzag bone platforms every 2 rows (100% climbable up & fast drop down)
    fillRect(73, 13, 75, 13, TILES.PLATFORM);
    fillRect(76, 15, 78, 15, TILES.PLATFORM);
    fillRect(73, 17, 75, 17, TILES.PLATFORM);
    fillRect(76, 19, 78, 19, TILES.PLATFORM);
    fillRect(73, 21, 75, 21, TILES.PLATFORM);
    fillRect(76, 23, 78, 23, TILES.PLATFORM);

    // Lower Catacomb Hall & Pogo Corridor #2 (cols 80..95)
    fillRect(80, 2, 95, 12, TILES.STONE);
    fillRect(80, 12, 95, 12, TILES.BRICK);
    fillRect(89, 8, 94, 12, TILES.EMPTY);           // Vaulted dome above Soul Shrine #2

    // Spike corridor #2 (cols 82..85: floor row 26, spikes row 25)
    fillRect(82, 26, 85, 29, TILES.STONE);
    fillRect(82, 25, 85, 25, TILES.SPIKE_UP);
    fillRect(83, 23, 84, 23, TILES.PLATFORM);       // Overhead bone ledge

    // Bone Knight #2 arena & Soul Shrine #2 dais (cols 86..95)
    fillRect(86, 25, 95, 29, TILES.STONE);
    fillRect(86, 25, 95, 25, TILES.BRICK);
    fillRect(91, 24, 93, 24, TILES.BRICK);          // 1-tile shrine dais (keeps knight cleanly left)

    // =========================================================================
    // ZONE 3: SANCTUM OF THE FALLEN WARDEN (Cols 96 - 139)
    // =========================================================================
    // Grand vaulted ceiling
    fillRect(96, 2, 137, 6, TILES.STONE);
    fillRect(96, 6, 137, 6, TILES.BRICK);
    // Gate arch header (cols 96..97 down to row 16)
    fillRect(96, 7, 97, 16, TILES.BRICK);
    // Boss Gate (cols 96..97, rows 17..24) - solid when bossGateLocked is true
    fillRect(96, 17, 97, 24, TILES.GATE);

    // Vaulted rib arches along ceiling
    fillRect(104, 7, 105, 8, TILES.BRICK);
    fillRect(112, 7, 113, 8, TILES.BRICK);
    fillRect(121, 7, 122, 8, TILES.BRICK);
    fillRect(129, 7, 130, 8, TILES.BRICK);

    // Arena flat floor (cols 96..137 at row 25)
    fillRect(96, 25, 137, 29, TILES.STONE);
    fillRect(96, 25, 137, 25, TILES.BRICK);

    // 2 strategic mid-height one-way platforms (row 23 = 80px above floor, single-jump reachable!)
    fillRect(106, 23, 110, 23, TILES.PLATFORM);
    fillRect(124, 23, 128, 23, TILES.PLATFORM);

    // -------------------------------------------------------------------------
    // ENTITIES, INTERACTABLES & ATMOSPHERIC PROPS
    // -------------------------------------------------------------------------
    const playerSpawn = {
      x: 4 * tileSize + (tileSize - 26) * 0.5,
      y: 25 * tileSize - 46,
    };

    const shrines = [
      {
        id: 'shrine_crypt',
        ...floorPoint(7, 25),
        name: 'Forsaken Vestibule',
        activated: true,
      },
      {
        id: 'shrine_catacombs',
        ...floorPoint(92, 24),
        name: 'Sanctum Threshold',
        activated: false,
      },
    ];

    const loreTablets = [
      {
        ...floorPoint(24, 23),
        title: 'THE PALE COVENANT',
        text: 'Strike downward [S + Slash] upon spikes and foes to pogo rebound and renew your Shadow Dash.',
      },
      {
        ...floorPoint(68, 11),
        title: 'THE SHATTERED SHIELDS',
        text: 'Bone Knights guard their front with cursed shields. Shadow Dash [Shift] behind them or pogo above their helm.',
      },
    ];

    const urns = [
      floorPoint(10, 25),
      floorPoint(11, 25),
      floorPoint(39, 23),
      floorPoint(41, 25),
      floorPoint(51, 25),
      floorPoint(55, 11),
      floorPoint(70, 11),
      floorPoint(81, 25),
      floorPoint(94, 25),
      floorPoint(95, 25),
    ];

    const lanterns = [
      // Zone 1
      { x: 5 * tileSize + 20, y: 12 * tileSize, chainLen: 56, color: PALETTE.amber, angle: 0, angVel: 0 },
      { x: 11 * tileSize + 20, y: 9 * tileSize, chainLen: 64, color: PALETTE.soulCyan, angle: 0.04, angVel: 0 },
      { x: 19 * tileSize + 20, y: 9 * tileSize, chainLen: 72, color: PALETTE.amber, angle: -0.03, angVel: 0 },
      { x: 28 * tileSize + 20, y: 9 * tileSize, chainLen: 78, color: PALETTE.soulCyan, angle: 0.02, angVel: 0 },
      { x: 38 * tileSize + 20, y: 9 * tileSize, chainLen: 70, color: PALETTE.amber, angle: -0.04, angVel: 0 },
      // Zone 2
      { x: 46 * tileSize + 20, y: 4 * tileSize, chainLen: 95, color: PALETTE.soulCyan, angle: 0.03, angVel: 0 },
      { x: 51 * tileSize + 20, y: 4 * tileSize, chainLen: 90, color: PALETTE.wraithViolet, angle: -0.02, angVel: 0 },
      { x: 57 * tileSize + 20, y: 4 * tileSize, chainLen: 68, color: PALETTE.amber, angle: 0.04, angVel: 0 },
      { x: 68 * tileSize + 20, y: 4 * tileSize, chainLen: 68, color: PALETTE.soulCyan, angle: -0.03, angVel: 0 },
      { x: 75 * tileSize + 20, y: 4 * tileSize, chainLen: 105, color: PALETTE.wraithViolet, angle: 0.02, angVel: 0 },
      { x: 87 * tileSize + 20, y: 13 * tileSize, chainLen: 65, color: PALETTE.amber, angle: -0.02, angVel: 0 },
      { x: 92 * tileSize + 20, y: 8 * tileSize, chainLen: 72, color: PALETTE.soulCyan, angle: 0.03, angVel: 0 },
      // Zone 3 (Boss Sanctum)
      { x: 102 * tileSize + 20, y: 7 * tileSize, chainLen: 92, color: PALETTE.crimson, angle: 0.02, angVel: 0 },
      { x: 110 * tileSize + 20, y: 7 * tileSize, chainLen: 84, color: PALETTE.soulCyan, angle: -0.03, angVel: 0 },
      { x: 118 * tileSize + 20, y: 7 * tileSize, chainLen: 98, color: PALETTE.wraithViolet, angle: 0.01, angVel: 0 },
      { x: 126 * tileSize + 20, y: 7 * tileSize, chainLen: 84, color: PALETTE.soulCyan, angle: -0.02, angVel: 0 },
      { x: 134 * tileSize + 20, y: 7 * tileSize, chainLen: 92, color: PALETTE.crimson, angle: 0.03, angVel: 0 },
    ];

    const enemySpawns = [
      // Zone 1: Easy Crypt Crawlers
      { type: 'crawler', ...floorPoint(19, 25) },
      { type: 'crawler', ...floorPoint(34, 23) },
      // Zone 2: Crawlers, Lantern Wisps, and Bone Knights
      { type: 'crawler', ...floorPoint(46, 25) },
      { type: 'wisp', x: 58 * tileSize + 20, y: 8 * tileSize },
      { type: 'crawler', ...floorPoint(67, 11) },
      { type: 'wisp', x: 75 * tileSize + 20, y: 19 * tileSize },
      { type: 'crawler', ...floorPoint(75, 25) },
      { type: 'knight', ...floorPoint(80, 25) },
      { type: 'knight', ...floorPoint(88, 25) },
    ];

    const bossSpawn = floorPoint(128, 25);

    const level = {
      cols,
      rows,
      tileSize,
      width,
      height,
      grid,
      playerSpawn,
      shrines,
      loreTablets,
      urns,
      lanterns,
      enemySpawns,
      bossSpawn,
      bossTriggerX: 102 * tileSize,
      bossArenaBounds: {
        minX: 96 * tileSize,
        maxX: 139 * tileSize,
      },
      bossGateLocked: false,
      bossDefeated: false,

      getTile(col, row) {
        if (col < 0 || col >= cols || row < 0 || row >= rows) {
          return TILES.STONE;
        }
        return grid[row][col];
      },

      isSolidAt(col, row) {
        if (col < 0 || col >= cols || row < 0 || row >= rows) {
          return true;
        }
        const t = grid[row][col];
        if (t === TILES.STONE || t === TILES.BRICK) return true;
        if (t === TILES.GATE && this.bossGateLocked) return true;
        return false;
      },

      isOneWayAt(col, row) {
        if (col < 0 || col >= cols || row < 0 || row >= rows) {
          return false;
        }
        return grid[row][col] === TILES.PLATFORM;
      },

      isSpikeAt(col, row) {
        if (col < 0 || col >= cols || row < 0 || row >= rows) {
          return false;
        }
        const t = grid[row][col];
        return t === TILES.SPIKE_UP || t === TILES.SPIKE_DOWN;
      },
    };

    return level;
  }

  ReaperGame.Level = {
    createLevel,
  };
})(window);
