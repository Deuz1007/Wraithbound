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
    const cols = 300;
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
    fillRect(298, 0, 299, rows - 1, TILES.STONE);   // Right boundary wall

    // Exit gate of Zone 3 (Sanctum of the Fallen Warden) at col 138
    fillRect(138, 2, 139, 19, TILES.BRICK);
    fillRect(138, 20, 138, 24, TILES.GATE);
    fillRect(138, 25, 139, 31, TILES.STONE);

    // =========================================================================
    // ZONE 4: THE ABYSSAL SPIRE (Cols 140 - 245) - Serious Platforming & Combat
    // =========================================================================
    fillRect(140, 2, 245, 4, TILES.STONE);
    fillRect(140, 4, 245, 4, TILES.BRICK);

    // Entrance terrace (cols 140..149)
    fillRect(140, 25, 149, 31, TILES.STONE);
    fillRect(140, 25, 149, 25, TILES.BRICK);

    // Multi-tier spike chasm #1 (cols 150..169)
    fillRect(150, 29, 169, 31, TILES.STONE);
    fillRect(150, 28, 169, 28, TILES.SPIKE_UP);
    fillRect(151, 23, 154, 23, TILES.PLATFORM);
    fillRect(156, 20, 159, 20, TILES.PLATFORM);
    fillRect(157, 25, 161, 25, TILES.PLATFORM);
    fillRect(162, 22, 165, 22, TILES.PLATFORM);
    fillRect(163, 17, 167, 17, TILES.PLATFORM);

    // Mid-spire stone island (cols 170..180)
    fillRect(170, 23, 180, 31, TILES.STONE);
    fillRect(170, 23, 180, 23, TILES.BRICK);
    fillRect(172, 18, 178, 18, TILES.PLATFORM);
    fillRect(174, 13, 176, 13, TILES.PLATFORM);

    // Spike chasm #2 & vertical ascent (cols 181..198)
    fillRect(181, 29, 198, 31, TILES.STONE);
    fillRect(181, 28, 198, 28, TILES.SPIKE_UP);
    fillRect(182, 22, 185, 22, TILES.PLATFORM);
    fillRect(187, 19, 190, 19, TILES.PLATFORM);
    fillRect(187, 25, 191, 25, TILES.PLATFORM);
    fillRect(192, 21, 195, 21, TILES.PLATFORM);
    fillRect(194, 16, 197, 16, TILES.PLATFORM);

    // Midpoint Shrine Terrace (cols 199..209)
    fillRect(199, 22, 209, 31, TILES.STONE);
    fillRect(199, 22, 209, 22, TILES.BRICK);
    fillRect(201, 17, 207, 17, TILES.PLATFORM);

    // Gauntlet Bridge & Floating Ruins (cols 210..245)
    fillRect(210, 29, 245, 31, TILES.STONE);
    fillRect(210, 28, 245, 28, TILES.SPIKE_UP);
    fillRect(211, 23, 216, 27, TILES.STONE);
    fillRect(211, 23, 216, 23, TILES.BRICK);
    fillRect(218, 20, 221, 20, TILES.PLATFORM);
    fillRect(223, 24, 229, 27, TILES.STONE);
    fillRect(223, 24, 229, 24, TILES.BRICK);
    fillRect(224, 18, 228, 18, TILES.PLATFORM);
    fillRect(231, 21, 234, 21, TILES.PLATFORM);
    fillRect(236, 17, 239, 17, TILES.PLATFORM);
    fillRect(237, 24, 241, 24, TILES.PLATFORM);
    fillRect(242, 21, 245, 21, TILES.PLATFORM);

    // =========================================================================
    // ZONE 5: SANCTUM OF THE PALE SERAPH (Cols 246 - 299)
    // =========================================================================
    fillRect(246, 2, 297, 5, TILES.STONE);
    fillRect(246, 5, 297, 5, TILES.BRICK);

    // Boss 2 gate at col 248
    fillRect(248, 6, 248, 19, TILES.BRICK);
    fillRect(248, 20, 248, 24, TILES.GATE);

    // Arena floor
    fillRect(246, 25, 297, 31, TILES.STONE);
    fillRect(246, 25, 297, 25, TILES.BRICK);

    // Tactical arena platforms
    fillRect(256, 20, 261, 20, TILES.PLATFORM);
    fillRect(268, 16, 274, 16, TILES.PLATFORM);
    fillRect(280, 20, 285, 20, TILES.PLATFORM);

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
      // Zone 4 (The Abyssal Spire)
      { x: 145 * tileSize + 20, y: 5 * tileSize, chainLen: 78, color: PALETTE.soulCyan, angle: 0.02, angVel: 0 },
      { x: 160 * tileSize + 20, y: 5 * tileSize, chainLen: 86, color: PALETTE.wraithViolet, angle: -0.03, angVel: 0 },
      { x: 175 * tileSize + 20, y: 5 * tileSize, chainLen: 74, color: PALETTE.amber, angle: 0.02, angVel: 0 },
      { x: 190 * tileSize + 20, y: 5 * tileSize, chainLen: 88, color: PALETTE.crimson, angle: -0.02, angVel: 0 },
      { x: 204 * tileSize + 20, y: 5 * tileSize, chainLen: 72, color: PALETTE.soulCyan, angle: 0.03, angVel: 0 },
      { x: 220 * tileSize + 20, y: 5 * tileSize, chainLen: 82, color: PALETTE.wraithViolet, angle: -0.02, angVel: 0 },
      { x: 235 * tileSize + 20, y: 5 * tileSize, chainLen: 80, color: PALETTE.crimson, angle: 0.02, angVel: 0 },
      // Zone 5 (Sanctum of the Pale Seraph)
      { x: 258 * tileSize + 20, y: 6 * tileSize, chainLen: 90, color: PALETTE.soulCyan, angle: -0.02, angVel: 0 },
      { x: 271 * tileSize + 20, y: 6 * tileSize, chainLen: 84, color: PALETTE.wraithViolet, angle: 0.02, angVel: 0 },
      { x: 284 * tileSize + 20, y: 6 * tileSize, chainLen: 90, color: PALETTE.crimson, angle: -0.03, angVel: 0 },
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
      // Zone 4: The Abyssal Spire (Serious Platforming & Combat)
      { type: 'crawler', ...floorPoint(145, 25) },
      { type: 'wisp', x: 154 * tileSize + 20, y: 17 * tileSize },
      { type: 'wisp', x: 164 * tileSize + 20, y: 14 * tileSize },
      { type: 'knight', ...floorPoint(173, 23) },
      { type: 'crawler', ...floorPoint(177, 23) },
      { type: 'wisp', x: 184 * tileSize + 20, y: 18 * tileSize },
      { type: 'wisp', x: 194 * tileSize + 20, y: 13 * tileSize },
      { type: 'knight', ...floorPoint(213, 23) },
      { type: 'wisp', x: 220 * tileSize + 20, y: 16 * tileSize },
      { type: 'knight', ...floorPoint(226, 24) },
      { type: 'crawler', ...floorPoint(226, 18) },
      { type: 'wisp', x: 237 * tileSize + 20, y: 14 * tileSize },
    ];

    // Add Zone 4 shrines & lore
    shrines.push(floorPoint(143, 25));
    shrines.push(floorPoint(203, 22));
    loreTablets.push({
      ...floorPoint(147, 25),
      title: 'THE ABYSSAL SPIRE',
      text: 'The Fallen Warden was merely the gatekeeper. Use your Spectral Wings (double jump) to conquer the Abyssal Spire.',
    });
    loreTablets.push({
      ...floorPoint(207, 22),
      title: 'SANCTUM OF THE SERAPH',
      text: 'Beyond the gauntlet awaits Vesper, the Pale Seraph. Strike from the air and weave between its astral spears.',
    });
    urns.push(floorPoint(175, 23), floorPoint(201, 22), floorPoint(225, 24), floorPoint(246, 25));

    const bossSpawn = floorPoint(128, 25);
    const boss2Spawn = floorPoint(282, 25);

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
        maxX: 138 * tileSize,
      },
      bossGateLocked: false,
      bossDefeated: false,
      boss2Spawn,
      boss2TriggerX: 252 * tileSize,
      boss2ArenaBounds: {
        minX: 248 * tileSize,
        maxX: 297 * tileSize,
      },
      boss2GateLocked: false,
      boss2Defeated: false,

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
        if (t === TILES.GATE) {
          if (col >= 240) return this.boss2GateLocked;
          if (col >= 136) return !this.bossDefeated || this.bossGateLocked;
          return this.bossGateLocked;
        }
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

  /**
   * Builds Map 2 (180x34): The Abyssal Spire — dense platforms, verticality, and serious enemy encounters.
   */
  function createLevel2() {
    const cols = 180;
    const rows = 34;
    const tileSize = CONFIG.TILE_SIZE || 40;
    const width = cols * tileSize;
    const height = rows * tileSize;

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

    function floorPoint(c, r) {
      return { x: c * tileSize + tileSize * 0.5, y: r * tileSize };
    }

    // Outer boundaries
    fillRect(0, 0, cols - 1, 1, TILES.STONE);
    fillRect(0, 32, cols - 1, 33, TILES.STONE);
    fillRect(0, 0, 1, rows - 1, TILES.STONE);
    fillRect(cols - 2, 0, cols - 1, rows - 1, TILES.STONE);

    // =========================================================================
    // ZONE 1: THE SHATTERED BASTION (Cols 2 - 55)
    // =========================================================================
    fillRect(2, 2, 55, 4, TILES.STONE);
    fillRect(2, 4, 55, 4, TILES.BRICK);

    // Starting bastion ledge
    fillRect(2, 26, 12, 31, TILES.STONE);
    fillRect(2, 26, 12, 26, TILES.BRICK);

    // First multi-tier platforming chasm (cols 13..31)
    fillRect(13, 30, 31, 31, TILES.STONE);
    fillRect(13, 29, 31, 29, TILES.SPIKE_UP);
    // Lower & upper platform routes
    fillRect(14, 24, 17, 24, TILES.PLATFORM);
    fillRect(19, 21, 22, 21, TILES.PLATFORM);
    fillRect(20, 26, 24, 26, TILES.PLATFORM);
    fillRect(25, 23, 28, 23, TILES.PLATFORM);
    fillRect(26, 18, 30, 18, TILES.PLATFORM);

    // Mid-bastion stone island (cols 32..41)
    fillRect(32, 24, 41, 31, TILES.STONE);
    fillRect(32, 24, 41, 24, TILES.BRICK);
    fillRect(34, 19, 39, 19, TILES.PLATFORM);
    fillRect(36, 14, 38, 14, TILES.PLATFORM);

    // Spike trench & staggered platforms into Zone 2 (cols 42..55)
    fillRect(42, 30, 55, 31, TILES.STONE);
    fillRect(42, 29, 55, 29, TILES.SPIKE_UP);
    fillRect(43, 23, 46, 23, TILES.PLATFORM);
    fillRect(48, 20, 51, 20, TILES.PLATFORM);
    fillRect(48, 26, 52, 26, TILES.PLATFORM);
    fillRect(53, 23, 55, 23, TILES.PLATFORM);

    // =========================================================================
    // ZONE 2: THE ABYSSAL GAUNTLET (Cols 56 - 125)
    // =========================================================================
    fillRect(56, 2, 125, 3, TILES.STONE);

    // Lower & upper split arena (cols 56..74)
    fillRect(56, 25, 74, 31, TILES.STONE);
    fillRect(56, 25, 74, 25, TILES.BRICK);
    fillRect(58, 20, 62, 20, TILES.PLATFORM);
    fillRect(64, 17, 68, 17, TILES.PLATFORM);
    fillRect(69, 21, 73, 21, TILES.PLATFORM);
    fillRect(60, 13, 64, 13, TILES.PLATFORM);

    // Vertical wall-jump & platform spire (cols 75..85)
    fillRect(75, 29, 85, 31, TILES.STONE);
    fillRect(75, 28, 85, 28, TILES.SPIKE_UP);
    fillRect(76, 24, 79, 24, TILES.PLATFORM);
    fillRect(81, 21, 84, 21, TILES.PLATFORM);
    fillRect(76, 17, 79, 17, TILES.PLATFORM);
    fillRect(81, 14, 84, 14, TILES.PLATFORM);

    // Midpoint Shrine Terrace (cols 86..95)
    fillRect(86, 22, 95, 31, TILES.STONE);
    fillRect(86, 22, 95, 22, TILES.BRICK);
    fillRect(88, 17, 93, 17, TILES.PLATFORM);

    // Gauntlet Bridge & Floating Ruins (cols 96..125)
    fillRect(96, 30, 125, 31, TILES.STONE);
    fillRect(96, 29, 125, 29, TILES.SPIKE_UP);
    // Solid stone islands + connecting platforms
    fillRect(97, 24, 102, 28, TILES.STONE);
    fillRect(97, 24, 102, 24, TILES.BRICK);
    fillRect(104, 21, 107, 21, TILES.PLATFORM);
    fillRect(109, 25, 115, 28, TILES.STONE);
    fillRect(109, 25, 115, 25, TILES.BRICK);
    fillRect(110, 19, 114, 19, TILES.PLATFORM);
    fillRect(117, 22, 120, 22, TILES.PLATFORM);
    fillRect(121, 18, 124, 18, TILES.PLATFORM);
    fillRect(122, 25, 125, 25, TILES.PLATFORM);

    // =========================================================================
    // ZONE 3: THRONE OF THE ABYSSAL WARDEN (Cols 126 - 179)
    // =========================================================================
    fillRect(126, 2, 178, 5, TILES.STONE);
    fillRect(126, 5, 178, 5, TILES.BRICK);

    // Boss gate at col 130
    fillRect(130, 6, 130, 19, TILES.BRICK);
    fillRect(130, 20, 130, 25, TILES.GATE);

    // Arena floor
    fillRect(126, 26, 178, 31, TILES.STONE);
    fillRect(126, 26, 178, 26, TILES.BRICK);

    // Tactical arena platforms
    fillRect(138, 21, 143, 21, TILES.PLATFORM);
    fillRect(150, 17, 156, 17, TILES.PLATFORM);
    fillRect(162, 21, 167, 21, TILES.PLATFORM);

    const playerSpawn = { x: 4 * tileSize, y: 24 * tileSize };

    const shrines = [
      floorPoint(6, 26),
      floorPoint(90, 22),
    ];

    const loreTablets = [
      {
        ...floorPoint(9, 26),
        title: 'THE ABYSSAL SPIRE',
        text: 'The tutorial crypt was merely the threshold. Beyond these stones, the Abyssal Spire demands mastery of blade, dash, and pogo.',
      },
      {
        ...floorPoint(93, 22),
        title: 'EDGE OF THE GAUNTLET',
        text: 'Few wraiths cross the Shattered Bastion. Ahead lies the Abyssal Warden—strike from above and never linger on one tier.',
      },
    ];

    const urns = [
      floorPoint(11, 26),
      floorPoint(35, 24),
      floorPoint(61, 25),
      floorPoint(87, 22),
      floorPoint(112, 25),
      floorPoint(128, 26),
    ];

    const lanterns = [
      { x: 6 * tileSize + 20, y: 5 * tileSize, chainLen: 72, color: PALETTE.soulCyan, angle: 0.02, angVel: 0 },
      { x: 20 * tileSize + 20, y: 5 * tileSize, chainLen: 84, color: PALETTE.wraithViolet, angle: -0.03, angVel: 0 },
      { x: 36 * tileSize + 20, y: 5 * tileSize, chainLen: 76, color: PALETTE.amber, angle: 0.03, angVel: 0 },
      { x: 50 * tileSize + 20, y: 5 * tileSize, chainLen: 88, color: PALETTE.soulCyan, angle: -0.02, angVel: 0 },
      { x: 65 * tileSize + 20, y: 4 * tileSize, chainLen: 80, color: PALETTE.crimson, angle: 0.02, angVel: 0 },
      { x: 80 * tileSize + 20, y: 4 * tileSize, chainLen: 92, color: PALETTE.wraithViolet, angle: -0.03, angVel: 0 },
      { x: 91 * tileSize + 20, y: 4 * tileSize, chainLen: 74, color: PALETTE.soulCyan, angle: 0.02, angVel: 0 },
      { x: 105 * tileSize + 20, y: 4 * tileSize, chainLen: 84, color: PALETTE.amber, angle: -0.02, angVel: 0 },
      { x: 119 * tileSize + 20, y: 4 * tileSize, chainLen: 80, color: PALETTE.crimson, angle: 0.03, angVel: 0 },
      { x: 140 * tileSize + 20, y: 6 * tileSize, chainLen: 90, color: PALETTE.crimson, angle: -0.02, angVel: 0 },
      { x: 153 * tileSize + 20, y: 6 * tileSize, chainLen: 84, color: PALETTE.soulCyan, angle: 0.02, angVel: 0 },
      { x: 166 * tileSize + 20, y: 6 * tileSize, chainLen: 90, color: PALETTE.wraithViolet, angle: -0.03, angVel: 0 },
    ];

    const enemySpawns = [
      // Zone 1: Dense platform & bastion guards
      { type: 'wisp', x: 16 * tileSize + 20, y: 19 * tileSize },
      { type: 'crawler', ...floorPoint(22, 26) },
      { type: 'wisp', x: 27 * tileSize + 20, y: 15 * tileSize },
      { type: 'knight', ...floorPoint(34, 24) },
      { type: 'crawler', ...floorPoint(38, 24) },
      { type: 'wisp', x: 45 * tileSize + 20, y: 18 * tileSize },
      { type: 'crawler', ...floorPoint(50, 26) },
      // Zone 2: The Abyssal Gauntlet
      { type: 'knight', ...floorPoint(60, 25) },
      { type: 'knight', ...floorPoint(69, 25) },
      { type: 'wisp', x: 65 * tileSize + 20, y: 13 * tileSize },
      { type: 'crawler', ...floorPoint(71, 21) },
      { type: 'wisp', x: 78 * tileSize + 20, y: 19 * tileSize },
      { type: 'wisp', x: 82 * tileSize + 20, y: 11 * tileSize },
      { type: 'knight', ...floorPoint(99, 24) },
      { type: 'wisp', x: 105 * tileSize + 20, y: 16 * tileSize },
      { type: 'knight', ...floorPoint(112, 25) },
      { type: 'crawler', ...floorPoint(112, 19) },
      { type: 'wisp', x: 120 * tileSize + 20, y: 14 * tileSize },
    ];

    const bossSpawn = floorPoint(164, 26);

    const level = {
      levelIndex: 2,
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
      bossTriggerX: 135 * tileSize,
      bossArenaBounds: {
        minX: 126 * tileSize,
        maxX: 178 * tileSize,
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
        if (t === TILES.GATE) {
          if (col >= 240) return this.boss2GateLocked;
          if (col >= 136) return !this.bossDefeated || this.bossGateLocked;
          return this.bossGateLocked;
        }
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
    TOTAL_LEVELS: 2,
  };
})(window);
