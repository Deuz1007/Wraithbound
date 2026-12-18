(function (global) {
  'use strict';

  const ReaperGame = (global.ReaperGame = global.ReaperGame || {});
  const { CONFIG, STATE, TILES, PALETTE, PHYSICS } = ReaperGame;

  let activePlayer = null;

  // ---------------------------------------------------------------------------
  // Safe Cross-Module Helpers (Audio / World)
  // ---------------------------------------------------------------------------
  function callAudio(method) {
    const audio = ReaperGame.Audio;
    if (audio && typeof audio[method] === 'function') {
      audio[method]();
    }
  }

  function callWorld(game, method) {
    const worldModule = ReaperGame.World;
    const worldInst = game && game.world;
    const args = Array.prototype.slice.call(arguments, 2);
    if (worldModule && typeof worldModule[method] === 'function') {
      worldModule[method].apply(worldModule, args);
    } else if (worldInst && typeof worldInst[method] === 'function') {
      worldInst[method].apply(worldInst, args);
    }
  }

  function spawnParticles(game, x, y, opts) {
    callWorld(game, 'spawnParticles', x, y, opts);
  }

  function triggerHitstop(game, duration) {
    callWorld(game, 'triggerHitstop', duration);
  }

  function triggerShake(game, intensity, duration) {
    callWorld(game, 'triggerShake', intensity, duration);
  }

  // ---------------------------------------------------------------------------
  // Utility & Geometry Helpers
  // ---------------------------------------------------------------------------
  function clamp(val, min, max) {
    return val < min ? min : val > max ? max : val;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function moveToward(current, target, maxDelta) {
    if (Math.abs(target - current) <= maxDelta) return target;
    return current + Math.sign(target - current) * maxDelta;
  }

  function rectsOverlap(a, b) {
    return (
      a.x < b.x + b.w &&
      a.x + a.w > b.x &&
      a.y < b.y + b.h &&
      a.y + a.h > b.y
    );
  }

  function createCloakPoints(x, y, facing) {
    const pts = [];
    const anchorX = x + PHYSICS.PLAYER_W * 0.5 - facing * 4;
    const anchorY = y + 14;
    for (let i = 0; i < 6; i++) {
      const px = anchorX - facing * i * 5;
      const py = anchorY + i * 4.5;
      pts.push({ x: px, y: py, ox: px, oy: py });
    }
    return pts;
  }

  function resetCloakPoints(p) {
    const pts = createCloakPoints(p.x, p.y, p.facing);
    p.cloakPoints = pts;
  }

  function isSolidTile(level, col, row) {
    if (!level) return false;
    if (typeof level.isSolidAt === 'function') {
      if (level.isSolidAt(col, row)) return true;
    }
    if (typeof level.getTile === 'function') {
      const t = level.getTile(col, row);
      if (t === TILES.STONE || t === TILES.BRICK) return true;
      if (t === TILES.GATE && level.bossGateLocked) return true;
    }
    return false;
  }

  function isOneWayTile(level, col, row) {
    if (!level) return false;
    if (typeof level.isOneWayAt === 'function') {
      return level.isOneWayAt(col, row);
    }
    if (typeof level.getTile === 'function') {
      return level.getTile(col, row) === TILES.PLATFORM;
    }
    return false;
  }

  function isStandingOnOneWay(p, level) {
    if (!level) return false;
    const ts = level.tileSize || CONFIG.TILE_SIZE || 40;
    const footRow = Math.floor((p.y + p.h + 2) / ts);
    const leftCol = Math.floor((p.x + 2) / ts);
    const rightCol = Math.floor((p.x + p.w - 2) / ts);
    let foundOneWay = false;
    for (let col = leftCol; col <= rightCol; col++) {
      if (isSolidTile(level, col, footRow)) return false;
      if (isOneWayTile(level, col, footRow)) foundOneWay = true;
    }
    return foundOneWay;
  }

  function checkWallTouch(p, level) {
    if (!level) return 0;
    const ts = level.tileSize || CONFIG.TILE_SIZE || 40;
    const topRow = Math.floor((p.y + 5) / ts);
    const botRow = Math.floor((p.y + p.h - 5) / ts);

    const leftCol = Math.floor((p.x - 2) / ts);
    let touchLeft = false;
    for (let r = topRow; r <= botRow; r++) {
      if (isSolidTile(level, leftCol, r)) {
        touchLeft = true;
        break;
      }
    }

    const rightCol = Math.floor((p.x + p.w + 2) / ts);
    let touchRight = false;
    for (let r = topRow; r <= botRow; r++) {
      if (isSolidTile(level, rightCol, r)) {
        touchRight = true;
        break;
      }
    }

    if (touchLeft && !touchRight) return -1;
    if (touchRight && !touchLeft) return 1;
    if (touchLeft && touchRight) return p.facing || 1;
    return 0;
  }

  // ---------------------------------------------------------------------------
  // Player Factory
  // ---------------------------------------------------------------------------
  function createPlayer(x, y) {
    const startX = typeof x === 'number' ? x : 160;
    const startY = typeof y === 'number' ? y : 950;
    const p = {
      x: startX,
      y: startY,
      w: PHYSICS.PLAYER_W,
      h: PHYSICS.PLAYER_H,
      vx: 0,
      vy: 0,
      facing: 1,
      hp: PHYSICS.PLAYER_MAX_HP,
      maxHp: PHYSICS.PLAYER_MAX_HP,
      soul: 0,
      maxSoul: PHYSICS.PLAYER_MAX_SOUL,
      onGround: false,
      onWall: false,
      wallDir: 0,
      coyoteTimer: 0,
      canDoubleJump: true,
      wingTimer: 0,
      activeSoul: 'reaper',
      unlockedSouls: ['reaper', 'knight', 'samurai', 'swordsman', 'mage', 'felon', 'nameless'],
      comboStep: 0,
      jumpBufferTimer: 0,
      dashTimer: 0,
      dashCooldown: 0,
      canAirDash: true,
      slashTimer: 0,
      slashCooldown: 0,
      slashDir: 'right',
      slashHitIds: new Set(),
      invulnTimer: 0,
      healTimer: 0,
      isHealing: false,
      cloakPoints: createCloakPoints(startX, startY, 1),
      afterimages: [],
      shrineX: startX,
      shrineY: startY,
      alive: true,
      squashX: 1,
      squashY: 1,

      // Internal motion & VFX timers
      wallJumpLockTimer: 0,
      dropThroughTimer: 0,
      afterimageTimer: 0,
      healParticleTimer: 0,
      wallDustTimer: 0,
      hitFlashTimer: 0,
      healSuccessFlash: 0,
      wasOnGround: false,
      runCycle: 0,
      slashSwingSign: 1,
      touchWallDir: 0,
    };

    p.takeDamage = function (amount, knockX, game) {
      return damage(amount, knockX, game);
    };

    activePlayer = p;
    return p;
  }

  // ---------------------------------------------------------------------------
  // Cloak Verlet Simulation
  // ---------------------------------------------------------------------------
  function updateCloak(p, dt, time) {
    const pts = p.cloakPoints;
    if (!pts || pts.length === 0) return;

    const anchorX = p.x + p.w * 0.5 - p.facing * 4;
    const anchorY = p.y + 15;
    pts[0].x = anchorX;
    pts[0].y = anchorY;
    pts[0].ox = anchorX;
    pts[0].oy = anchorY;

    const windBias =
      p.dashTimer > 0
        ? -p.facing * 520
        : -p.facing * (45 + Math.abs(p.vx) * 0.16);
    const flutterAmp = p.dashTimer > 0 ? 120 : 28 + Math.abs(p.vx) * 0.08;
    const damping = 0.84;

    for (let i = 1; i < pts.length; i++) {
      const node = pts[i];
      const vx = (node.x - node.ox) * damping;
      const vy = (node.y - node.oy) * damping;
      node.ox = node.x;
      node.oy = node.y;

      const flutter = Math.sin(time * 11 - i * 1.15) * flutterAmp;
      const healLift = p.isHealing ? -160 : 0;
      const ay = 420 + healLift + flutter * 0.35;
      const ax = windBias + flutter * 0.5;

      node.x += vx + ax * dt * dt * 16;
      node.y += vy + ay * dt * dt * 16;
    }

    const segLen = 6.8;
    for (let iter = 0; iter < 4; iter++) {
      pts[0].x = anchorX;
      pts[0].y = anchorY;
      for (let i = 1; i < pts.length; i++) {
        const prev = pts[i - 1];
        const curr = pts[i];
        const dx = curr.x - prev.x;
        const dy = curr.y - prev.y;
        const dist = Math.hypot(dx, dy) || 0.0001;
        const diff = (dist - segLen) / dist;
        if (i === 1) {
          curr.x -= dx * diff;
          curr.y -= dy * diff;
        } else {
          prev.x += dx * diff * 0.25;
          prev.y += dy * diff * 0.25;
          curr.x -= dx * diff * 0.75;
          curr.y -= dy * diff * 0.75;
        }
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Scythe Slash Hitbox & Combat Resolution
  // ---------------------------------------------------------------------------
  function getSlashHitbox(p) {
    const cx = p.x + p.w * 0.5;
    const cy = p.y + p.h * 0.5;
    const range = PHYSICS.SLASH_RANGE;
    const arcW = PHYSICS.SLASH_ARC_WIDTH;

    switch (p.slashDir) {
      case 'left':
        return {
          x: cx - range - 6,
          y: cy - arcW * 0.5,
          w: range + 12,
          h: arcW,
        };
      case 'up':
        return {
          x: cx - arcW * 0.5,
          y: cy - range - 10,
          w: arcW,
          h: range + 16,
        };
      case 'down':
        return {
          x: cx - arcW * 0.5,
          y: cy - 4,
          w: arcW,
          h: range + 14,
        };
      case 'right':
      default:
        return {
          x: cx - 6,
          y: cy - arcW * 0.5,
          w: range + 12,
          h: arcW,
        };
    }
  }

  function triggerPogo(p, game, hitX, hitY) {
    p.vy = PHYSICS.POGO_VEL;
    p.canAirDash = true;
    p.onGround = false;
    p.squashX = 0.8;
    p.squashY = 1.24;
    callAudio('playPogo');
    triggerHitstop(game, 0.04);
    triggerShake(game, 4, 0.12);
    spawnParticles(game, hitX, hitY, {
      count: 10,
      color: PALETTE.soulCyan,
      speedMin: 80,
      speedMax: 240,
      life: 0.28,
      size: 3.5,
    });
  }

  function applyEntityHit(p, target, slashBox, game) {
    if (!target || target.alive === false || target.hp <= 0) return;
    if (p.slashHitIds.has(target)) return;

    const targetBox = {
      x: target.x,
      y: target.y,
      w: target.w || 32,
      h: target.h || 32,
    };
    if (!rectsOverlap(slashBox, targetBox)) return;

    p.slashHitIds.add(target);

    let knockX = p.facing * 240;
    let knockY = -120;
    if (p.slashDir === 'up') {
      knockX = p.facing * 70;
      knockY = -230;
    } else if (p.slashDir === 'down') {
      knockX = p.facing * 50;
      knockY = 90;
    }

    if (typeof target.takeDamage === 'function') {
      const hitLanded = target.takeDamage(1, knockX, knockY, game);
      if (hitLanded === false) {
        if (p.slashDir === 'down') {
          triggerPogo(p, game, p.x + p.w * 0.5, targetBox.y);
        }
        return;
      }
    } else {
      target.hp -= 1;
      if (target.hp <= 0) target.alive = false;
      callAudio('playHit');
    }

    p.soul = Math.min(p.maxSoul, p.soul + PHYSICS.SOUL_PER_HIT);

    const hitX = clamp(p.x + p.w * 0.5, targetBox.x, targetBox.x + targetBox.w);
    const hitY = clamp(p.y + p.h * 0.5, targetBox.y, targetBox.y + targetBox.h);

    if (p.slashDir === 'down') {
      triggerPogo(p, game, hitX, hitY);
    } else {
      if (p.onGround && (p.slashDir === 'left' || p.slashDir === 'right')) {
        p.vx = moveToward(p.vx, -p.facing * 120, 120);
      }
      triggerHitstop(game, 0.035);
      triggerShake(game, 3.5, 0.1);
    }
  }

  function resolveSlashHits(p, game) {
    if (p.slashTimer <= 0) return;

    const slashBox = getSlashHitbox(p);
    const entities = game && game.entities;

    if (entities) {
      // Enemies
      if (Array.isArray(entities.enemies)) {
        for (let i = 0; i < entities.enemies.length; i++) {
          applyEntityHit(p, entities.enemies[i], slashBox, game);
        }
      }

      // Boss
      if (entities.boss) {
        applyEntityHit(p, entities.boss, slashBox, game);
      }
      if (entities.boss2) {
        applyEntityHit(p, entities.boss2, slashBox, game);
      }

      // Parry Enemy Projectiles
      if (Array.isArray(entities.projectiles)) {
        for (let i = 0; i < entities.projectiles.length; i++) {
          const proj = entities.projectiles[i];
          if (!proj || (!proj.fromEnemy && proj.owner !== 'enemy')) continue;
          const pr = proj.r || proj.radius || 7;
          const projBox = { x: proj.x - pr, y: proj.y - pr, w: pr * 2, h: pr * 2 };
          if (rectsOverlap(slashBox, projBox)) {
            proj.vx = -(proj.vx || 0) * 1.35;
            proj.vy = -(proj.vy || 0) * 1.35;
            proj.fromEnemy = false;
            proj.owner = 'player';
            proj.color = PALETTE.soulCyan;
            proj.damage = Math.max(proj.damage || 1, 20);
            p.invulnTimer = Math.max(p.invulnTimer || 0, 0.28);
            p.soul = Math.min(p.maxSoul || 100, (p.soul || 0) + 10);
            callAudio('playHit');
            spawnParticles(game, proj.x, proj.y, {
              count: 12,
              color: PALETTE.soulCyan,
              speedMin: 80,
              speedMax: 220,
              life: 0.3,
              size: 3.2,
            });
          }
        }
      }

      // Breakable Soul Urns
      if (Array.isArray(entities.urns)) {
        for (let i = 0; i < entities.urns.length; i++) {
          const urn = entities.urns[i];
          if (!urn || urn.broken) continue;
          if (p.slashHitIds.has(urn)) continue;

          const urnBox = {
            x: urn.x,
            y: urn.y,
            w: urn.w || 24,
            h: urn.h || 30,
          };
          if (rectsOverlap(slashBox, urnBox)) {
            p.slashHitIds.add(urn);
            if (typeof urn.takeDamage === 'function') {
              urn.takeDamage(1, p.facing * 90, -100, game);
            } else {
              urn.broken = true;
              callAudio('playUrnBreak');
              spawnParticles(game, urnBox.x + urnBox.w * 0.5, urnBox.y + urnBox.h * 0.5, {
                count: 10,
                color: PALETTE.soulCyan,
                speedMin: 60,
                speedMax: 200,
                life: 0.35,
                size: 3,
              });
            }
            p.soul = Math.min(p.maxSoul, p.soul + 12);
          }
        }
      }
    }

    // Floor Spike Pogo (SPIKE_UP)
    if (p.slashDir === 'down' && game && game.level && !p.slashHitIds.has('spike_pogo')) {
      const level = game.level;
      const ts = level.tileSize || CONFIG.TILE_SIZE || 40;
      const minC = Math.floor(slashBox.x / ts);
      const maxC = Math.floor((slashBox.x + slashBox.w) / ts);
      const minR = Math.floor(slashBox.y / ts);
      const maxR = Math.floor((slashBox.y + slashBox.h) / ts);

      for (let r = minR; r <= maxR; r++) {
        for (let c = minC; c <= maxC; c++) {
          const tile = typeof level.getTile === 'function' ? level.getTile(c, r) : TILES.EMPTY;
          if (tile === TILES.SPIKE_UP) {
            const spikeBox = {
              x: c * ts + 2,
              y: r * ts + 14,
              w: ts - 4,
              h: ts - 14,
            };
            if (rectsOverlap(slashBox, spikeBox)) {
              p.slashHitIds.add('spike_pogo');
              triggerPogo(p, game, c * ts + ts * 0.5, r * ts + 18);
              return;
            }
          }
        }
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Collision Resolution & Hazards
  // ---------------------------------------------------------------------------
  function resolveCollisions(p, dt, game) {
    const level = game && game.level;
    if (!level) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      return;
    }

    const ts = level.tileSize || CONFIG.TILE_SIZE || 40;

    // Horizontal pass
    p.x += p.vx * dt;
    const minRowX = Math.floor((p.y + 2) / ts);
    const maxRowX = Math.floor((p.y + p.h - 2) / ts);

    if (p.vx > 0) {
      const rightCol = Math.floor((p.x + p.w) / ts);
      for (let r = minRowX; r <= maxRowX; r++) {
        if (isSolidTile(level, rightCol, r)) {
          p.x = rightCol * ts - p.w;
          p.vx = 0;
          break;
        }
      }
    } else if (p.vx < 0) {
      const leftCol = Math.floor(p.x / ts);
      for (let r = minRowX; r <= maxRowX; r++) {
        if (isSolidTile(level, leftCol, r)) {
          p.x = (leftCol + 1) * ts;
          p.vx = 0;
          break;
        }
      }
    }

    // Vertical pass
    const prevBottom = p.y + p.h;
    p.y += p.vy * dt;
    p.onGround = false;

    const minColY = Math.floor((p.x + 2) / ts);
    const maxColY = Math.floor((p.x + p.w - 2) / ts);

    if (p.vy >= 0) {
      const botRow = Math.floor((p.y + p.h) / ts);
      let hitFloor = false;
      for (let c = minColY; c <= maxColY; c++) {
        if (isSolidTile(level, c, botRow)) {
          p.y = botRow * ts - p.h;
          p.vy = 0;
          p.onGround = true;
          hitFloor = true;
          break;
        }
      }

      if (!hitFloor && p.dropThroughTimer <= 0) {
        for (let c = minColY; c <= maxColY; c++) {
          if (isOneWayTile(level, c, botRow)) {
            const tileTop = botRow * ts;
            if (prevBottom <= tileTop + 7) {
              p.y = tileTop - p.h;
              p.vy = 0;
              p.onGround = true;
              break;
            }
          }
        }
      }
    } else {
      const topRow = Math.floor(p.y / ts);
      for (let c = minColY; c <= maxColY; c++) {
        if (isSolidTile(level, c, topRow)) {
          p.y = (topRow + 1) * ts;
          p.vy = 0;
          break;
        }
      }
    }

    // Clamp to level horizontal bounds safely
    if (typeof level.width === 'number') {
      p.x = clamp(p.x, 0, Math.max(0, level.width - p.w));
    }

    // Hazard spike overlap check
    if (p.invulnTimer <= 0 && p.dashTimer <= 0) {
      const hurtBox = {
        x: p.x + 4,
        y: p.y + 4,
        w: p.w - 8,
        h: p.h - 6,
      };
      const sMinC = Math.floor(hurtBox.x / ts);
      const sMaxC = Math.floor((hurtBox.x + hurtBox.w) / ts);
      const sMinR = Math.floor(hurtBox.y / ts);
      const sMaxR = Math.floor((hurtBox.y + hurtBox.h) / ts);

      for (let r = sMinR; r <= sMaxR; r++) {
        for (let c = sMinC; c <= sMaxC; c++) {
          const isSpike =
            typeof level.isSpikeAt === 'function'
              ? level.isSpikeAt(c, r)
              : false;
          if (!isSpike) continue;

          const tile = typeof level.getTile === 'function' ? level.getTile(c, r) : TILES.SPIKE_UP;
          const spikeBox =
            tile === TILES.SPIKE_DOWN
              ? { x: c * ts + 4, y: r * ts, w: ts - 8, h: ts * 0.55 }
              : { x: c * ts + 4, y: r * ts + ts * 0.45, w: ts - 8, h: ts * 0.55 };

          if (rectsOverlap(hurtBox, spikeBox)) {
            const knockDir = p.x + p.w * 0.5 < c * ts + ts * 0.5 ? -1 : 1;
            damage(1, knockDir * 220, game);
            if (p.alive) {
              p.vy = tile === TILES.SPIKE_DOWN ? 180 : -450;
              p.canAirDash = true;
            }
            return;
          }
        }
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Passive Shrine Checkpoint Attunement (prompts/rest handled by main.js)
  // ---------------------------------------------------------------------------
  function updateInteractions(p, input, game) {
    const level = game && game.level;
    if (!level || !Array.isArray(level.shrines)) return;

    const px = p.x + p.w * 0.5;
    const py = p.y + p.h * 0.5;

    for (let i = 0; i < level.shrines.length; i++) {
      const shrine = level.shrines[i];
      const dist = Math.hypot(px - shrine.x, py - (shrine.y - 24));
      if (dist <= 56 && !shrine.activated) {
        shrine.activated = true;
        p.shrineX = shrine.x - p.w * 0.5;
        p.shrineY = shrine.y - p.h;
        callAudio('playShrine');
        spawnParticles(game, shrine.x, shrine.y - 26, {
          count: 18,
          color: PALETTE.soulCyan,
          speedMin: 40,
          speedMax: 160,
          life: 0.6,
          size: 3.5,
        });
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Main Player Update
  // ---------------------------------------------------------------------------
  function update(dt, input, game) {
    const p = (game && game.player) || activePlayer;
    if (!p) return;
    activePlayer = p;

    const time = (game && typeof game.time === 'number') ? game.time : 0;

    // Update afterimages even if dead
    for (let i = p.afterimages.length - 1; i >= 0; i--) {
      p.afterimages[i].life -= dt;
      if (p.afterimages[i].life <= 0) {
        p.afterimages.splice(i, 1);
      }
    }

    if (!p.alive) {
      updateCloak(p, dt, time);
      return;
    }

    const inp = input || {};

    // Tick cooldowns & timers
    p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
    p.wingTimer = Math.max(0, (p.wingTimer || 0) - dt);
    p.jumpBufferTimer = Math.max(0, p.jumpBufferTimer - dt);
    p.dashCooldown = Math.max(0, p.dashCooldown - dt);
    p.slashTimer = Math.max(0, p.slashTimer - dt);
    p.slashCooldown = Math.max(0, p.slashCooldown - dt);
    p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    p.wallJumpLockTimer = Math.max(0, p.wallJumpLockTimer - dt);
    p.dropThroughTimer = Math.max(0, p.dropThroughTimer - dt);
    p.hitFlashTimer = Math.max(0, p.hitFlashTimer - dt);
    p.healSuccessFlash = Math.max(0, p.healSuccessFlash - dt);

    // Recover squash & stretch smoothly
    const sqRate = Math.min(1, dt * 16);
    p.squashX = lerp(p.squashX, 1, sqRate);
    p.squashY = lerp(p.squashY, 1, sqRate);

    // Track ground state for coyote & air-dash reset
    if (p.onGround) {
      p.coyoteTimer = PHYSICS.COYOTE_TIME;
      p.canAirDash = true;
      p.canDoubleJump = true;
    }

    // Wall detection for wall-slide & wall-jump
    const moveDir = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
    const touchWall = p.onGround ? 0 : checkWallTouch(p, game && game.level);
    p.touchWallDir = touchWall;
    const pressingTowardWall =
      touchWall !== 0 && ((touchWall === -1 && inp.left) || (touchWall === 1 && inp.right));
    p.onWall = !p.onGround && touchWall !== 0 && pressingTowardWall && p.vy > 0 && p.dashTimer <= 0;
    p.wallDir = touchWall;

    if (p.onWall) {
      p.canAirDash = true;
      p.vy = Math.min(p.vy, PHYSICS.WALL_SLIDE_SPEED);
      p.wallDustTimer -= dt;
      if (p.wallDustTimer <= 0) {
        p.wallDustTimer = 0.09;
        spawnParticles(game, p.x + (p.wallDir > 0 ? p.w : 0), p.y + p.h * 0.55, {
          count: 2,
          color: PALETTE.textMuted,
          speedMin: 15,
          speedMax: 50,
          life: 0.25,
          size: 2.2,
        });
      }
    }

    // Focus Heal channeling
    const wantsHeal =
      Boolean(inp.healHeld) &&
      p.onGround &&
      p.dashTimer <= 0 &&
      p.slashTimer <= 0 &&
      p.soul >= PHYSICS.HEAL_COST &&
      p.hp < p.maxHp &&
      !inp.jumpPressed &&
      !inp.dashPressed &&
      !inp.attackPressed &&
      !inp.castPressed;

    if (wantsHeal) {
      p.isHealing = true;
      p.vx = moveToward(p.vx, 0, PHYSICS.GROUND_DECEL * 1.6 * dt);
      p.healTimer += dt;
      p.healParticleTimer -= dt;

      if (p.healParticleTimer <= 0) {
        p.healParticleTimer = 0.06;
        spawnParticles(
          game,
          p.x + p.w * 0.5 + (Math.random() - 0.5) * 26,
          p.y + p.h - 4,
          {
            count: 2,
            color: PALETTE.soulCyan,
            speedMin: 35,
            speedMax: 95,
            angle: -Math.PI / 2,
            spread: 0.45,
            life: 0.42,
            size: 2.8,
          }
        );
      }

      if (p.healTimer >= PHYSICS.HEAL_CHANNEL_TIME) {
        p.hp = Math.min(p.maxHp, p.hp + 1);
        p.soul = Math.max(0, p.soul - PHYSICS.HEAL_COST);
        p.healTimer = 0;
        p.healSuccessFlash = 0.35;
        p.squashX = 0.85;
        p.squashY = 1.18;
        callAudio('playHeal');
        spawnParticles(game, p.x + p.w * 0.5, p.y + p.h * 0.5, {
          count: 18,
          color: PALETTE.soulCyan,
          speedMin: 70,
          speedMax: 210,
          life: 0.45,
          size: 3.5,
        });
        if (p.hp >= p.maxHp || p.soul < PHYSICS.HEAL_COST) {
          p.isHealing = false;
        }
      }
    } else {
      p.isHealing = false;
      p.healTimer = 0;
    }

    // Jump Buffer & Drop-through
    if (inp.jumpPressed) {
      if (p.onGround && inp.down && isStandingOnOneWay(p, game && game.level)) {
        p.dropThroughTimer = 0.18;
        p.onGround = false;
        p.coyoteTimer = 0;
        p.y += 2;
        p.vy = 60;
      } else {
        p.jumpBufferTimer = PHYSICS.JUMP_BUFFER;
      }
    }

    // Shadow Dash initiation
    if (
      inp.dashPressed &&
      p.dashCooldown <= 0 &&
      p.dashTimer <= 0 &&
      (p.onGround || p.onWall || p.canAirDash)
    ) {
      if (!p.onGround && !p.onWall) {
        p.canAirDash = false;
      }
      if (p.onWall && p.wallDir !== 0) {
        p.facing = -p.wallDir;
      } else if (moveDir !== 0) {
        p.facing = moveDir;
      }
      p.dashTimer = PHYSICS.DASH_DURATION;
      p.dashCooldown = PHYSICS.DASH_COOLDOWN;
      p.afterimageTimer = 0;
      p.vx = p.facing * PHYSICS.DASH_SPEED;
      p.vy = 0;
      p.isHealing = false;
      p.healTimer = 0;
      p.squashX = 1.32;
      p.squashY = 0.74;
      callAudio('playDash');
      spawnParticles(game, p.x + p.w * 0.5, p.y + p.h * 0.5, {
        count: 12,
        color: PALETTE.wraithViolet,
        speedMin: 60,
        speedMax: 210,
        life: 0.3,
        size: 3.2,
      });
    }

    // Soul Bolt Cast
    if (inp.castPressed && p.soul >= PHYSICS.CAST_COST && p.dashTimer <= 0) {
      if (moveDir !== 0 && p.slashTimer <= 0) {
        p.facing = moveDir;
      }
      p.soul -= PHYSICS.CAST_COST;
      p.isHealing = false;
      p.healTimer = 0;

      const projX = p.x + p.w * 0.5 + p.facing * 18;
      const projY = p.y + p.h * 0.44;
      if (game && game.entities && Array.isArray(game.entities.projectiles)) {
        game.entities.projectiles.push({
          owner: 'player',
          x: projX,
          y: projY,
          vx: p.facing * PHYSICS.CAST_SPEED,
          vy: 0,
          radius: 14,
          damage: 2,
          life: 1.4,
          kind: 'soul_bolt',
          facing: p.facing,
          hitIds: new Set(),
        });
      }

      p.vx = -p.facing * 150;
      if (!p.onGround) {
        p.vy = Math.min(p.vy, 35);
      }
      p.squashX = 0.85;
      p.squashY = 1.12;
      callAudio('playCast');
      triggerShake(game, 3, 0.09);
      spawnParticles(game, projX, projY, {
        count: 12,
        color: PALETTE.soulCyan,
        speedMin: 70,
        speedMax: 220,
        life: 0.32,
        size: 3.5,
      });
    }

    // Scythe Slash initiation
    if (inp.attackPressed && p.slashCooldown <= 0 && p.dashTimer <= 0) {
      if (moveDir !== 0) {
        p.facing = moveDir;
      }
      if (inp.down && !p.onGround) {
        p.slashDir = 'down';
      } else if (inp.up) {
        p.slashDir = 'up';
      } else {
        p.slashDir = p.facing > 0 ? 'right' : 'left';
      }
      const soul = (ReaperGame.SOULS && ReaperGame.SOULS[p.activeSoul]) || ReaperGame.SOULS.reaper;
      p.slashTimer = PHYSICS.SLASH_DURATION;
      p.slashCooldown = soul ? soul.cooldown : PHYSICS.SLASH_COOLDOWN;
      p.slashHitIds = new Set();
      p.slashSwingSign = -p.slashSwingSign;
      p.isHealing = false;
      p.healTimer = 0;
      if (soul && soul.type === 'combo') {
        p.comboStep = ((p.comboStep || 0) + 1) % 3;
      } else {
        p.comboStep = 0;
      }
      if (soul && soul.type === 'dagger') {
        p.vx += p.facing * 150;
      }
      if (soul && soul.type === 'projectile' && game && game.entities && Array.isArray(game.entities.projectiles)) {
        const aimX = p.slashDir === 'left' ? -1 : p.slashDir === 'right' ? 1 : p.facing;
        const aimY = p.slashDir === 'up' ? -1 : p.slashDir === 'down' ? 1 : 0;
        const len = Math.hypot(aimX, aimY) || 1;
        game.entities.projectiles.push({
          x: p.x + p.w * 0.5 + (aimX / len) * 18,
          y: p.y + p.h * 0.45 + (aimY / len) * 18,
          vx: (aimX / len) * 460,
          vy: (aimY / len) * 460,
          r: 7,
          damage: soul.damage,
          life: 1.4,
          color: soul.color,
          owner: 'player',
          fromEnemy: false,
        });
      }
      if (soul && soul.type === 'tentacle' && game && game.entities) {
        // Summon shadow tentacle beside the nearest enemy within 180px
        const px = p.x + p.w * 0.5;
        const py = p.y + p.h * 0.5;
        const candidates = [
          ...(Array.isArray(game.entities.enemies) ? game.entities.enemies : []),
          game.entities.boss,
          game.entities.boss2,
        ].filter((e) => e && e.alive && !e.dying);
        let nearest = null;
        let bestDist = 180;
        for (const e of candidates) {
          const ex = e.x + (e.w || 32) * 0.5;
          const ey = e.y + (e.h || 32) * 0.5;
          const d = Math.hypot(ex - px, ey - py);
          if (d < bestDist) {
            bestDist = d;
            nearest = e;
          }
        }
        if (nearest) {
          const tx = nearest.x + (nearest.w || 32) * 0.5;
          const ty = nearest.y + (nearest.h || 32) * 0.5;
          if (typeof nearest.takeDamage === 'function') {
            nearest.takeDamage(soul.damage, p.facing * 140, 0, game);
          } else {
            nearest.hp = Math.max(0, nearest.hp - soul.damage);
          }
          p.soul = Math.min(p.maxSoul || 100, (p.soul || 0) + 12);
          spawnParticles(game, tx, ty, {
            count: 16,
            color: '#a78bfa',
            speedMin: 40,
            speedMax: 160,
            life: 0.42,
            size: 4.5,
          });
          callWorld(game, 'addSlashArc', {
            x: tx,
            y: ty,
            dir: 'up',
            color: '#a78bfa',
          });
        }
      }
      callAudio('playSlash');
      callWorld(game, 'addSlashArc', {
        x: p.x + p.w * 0.5,
        y: p.y + p.h * 0.5,
        dir: p.slashDir,
        color: soul ? soul.color : PALETTE.soulCyan,
        radius: PHYSICS.SLASH_RANGE * 0.88,
        color: PALETTE.scytheGlow,
        duration: PHYSICS.SLASH_DURATION,
      });
    }

    // Active Dash vs Normal Movement & Jumps
    if (p.dashTimer > 0) {
      p.dashTimer -= dt;
      p.vx = p.facing * PHYSICS.DASH_SPEED;
      p.vy = 0;

      p.afterimageTimer -= dt;
      if (p.afterimageTimer <= 0) {
        p.afterimageTimer = 0.025;
        p.afterimages.push({
          x: p.x,
          y: p.y,
          facing: p.facing,
          life: 0.22,
          maxLife: 0.22,
          cloakPoints: p.cloakPoints.map((pt) => ({ x: pt.x, y: pt.y })),
        });
      }

      if (p.dashTimer <= 0) {
        p.dashTimer = 0;
        p.vx = p.facing * PHYSICS.MOVE_SPEED * 0.85;
      }
    } else {
      // Horizontal movement (paused while healing)
      if (!p.isHealing && p.wallJumpLockTimer <= 0) {
        if (moveDir !== 0) {
          if (p.slashTimer <= 0) {
            p.facing = moveDir;
          }
          const accel = p.onGround ? PHYSICS.GROUND_ACCEL : PHYSICS.AIR_ACCEL;
          p.vx = moveToward(p.vx, moveDir * PHYSICS.MOVE_SPEED, accel * dt);
        } else {
          const decel = p.onGround ? PHYSICS.GROUND_DECEL : PHYSICS.AIR_DECEL;
          p.vx = moveToward(p.vx, 0, decel * dt);
        }
      }

      // Coyote Jump or Wall Jump
      if (p.jumpBufferTimer > 0) {
        if (p.coyoteTimer > 0) {
          p.vy = PHYSICS.JUMP_VEL;
          p.onGround = false;
          p.coyoteTimer = 0;
          p.jumpBufferTimer = 0;
          p.squashX = 0.78;
          p.squashY = 1.24;
          callAudio('playJump');
          spawnParticles(game, p.x + p.w * 0.5, p.y + p.h, {
            count: 7,
            color: PALETTE.textMuted,
            speedMin: 40,
            speedMax: 130,
            life: 0.25,
            size: 2.6,
          });
        } else if (touchWall !== 0) {
          p.vx = -touchWall * PHYSICS.WALL_JUMP_VX;
          p.vy = PHYSICS.WALL_JUMP_VY;
          p.facing = -touchWall;
          p.wallJumpLockTimer = PHYSICS.WALL_JUMP_LOCK;
          p.jumpBufferTimer = 0;
          p.onWall = false;
          p.squashX = 0.78;
          p.squashY = 1.24;
          callAudio('playJump');
          spawnParticles(game, p.x + (touchWall > 0 ? p.w : 0), p.y + p.h * 0.5, {
            count: 8,
            color: PALETTE.soulCyan,
            speedMin: 50,
            speedMax: 150,
            life: 0.26,
            size: 2.6,
          });
        } else if (p.canDoubleJump) {
          p.vy = PHYSICS.JUMP_VEL * 0.92;
          p.canDoubleJump = false;
          p.jumpBufferTimer = 0;
          p.wingTimer = 0.38;
          p.squashX = 0.74;
          p.squashY = 1.28;
          callAudio('playJump');
          spawnParticles(game, p.x + p.w * 0.5, p.y + p.h * 0.6, {
            count: 14,
            color: PALETTE.soulCyan,
            speedMin: 60,
            speedMax: 180,
            life: 0.34,
            size: 3.0,
          });
        }
      }

      // Variable jump height cut
      if (inp.jumpReleased && p.vy < 0) {
        p.vy *= PHYSICS.JUMP_CUT_MULT;
      }

      // Gravity
      p.vy = Math.min(PHYSICS.MAX_FALL_SPEED, p.vy + PHYSICS.GRAVITY * dt);
    }

    // Tile collision & spike hazards
    p.wasOnGround = p.onGround;
    resolveCollisions(p, dt, game);

    if (!p.wasOnGround && p.onGround) {
      p.squashX = 1.26;
      p.squashY = 0.76;
      callAudio('playLand');
      spawnParticles(game, p.x + p.w * 0.5, p.y + p.h, {
        count: 6,
        color: PALETTE.textMuted,
        speedMin: 30,
        speedMax: 110,
        life: 0.22,
        size: 2.4,
      });
    }

    // Run cycle animation phase
    if (p.onGround && Math.abs(p.vx) > 25) {
      p.runCycle += dt * (Math.abs(p.vx) / 36);
    } else {
      p.runCycle = 0;
    }

    // Slash hit detection
    if (p.slashTimer > 0) {
      resolveSlashHits(p, game);
    }

    // Shrine & Lore interactions
    updateInteractions(p, inp, game);

    // Cloak Verlet update
    updateCloak(p, dt, time);
  }

  // ---------------------------------------------------------------------------
  // Damage & Respawn
  // ---------------------------------------------------------------------------
  function damage(amount, knockX, game) {
    const p = (game && game.player) || activePlayer;
    if (!p || !p.alive) return false;
    if (p.invulnTimer > 0 || p.dashTimer > 0) return false;

    const dmg = typeof amount === 'number' ? amount : 1;
    p.hp = Math.max(0, p.hp - dmg);
    p.invulnTimer = PHYSICS.INVULN_DURATION;
    p.hitFlashTimer = 0.16;
    p.isHealing = false;
    p.healTimer = 0;

    if (typeof knockX === 'number' && knockX !== 0) {
      p.vx = knockX;
      p.wallJumpLockTimer = 0.14;
    } else {
      p.vx = -p.facing * 200;
    }
    p.vy = Math.min(p.vy, -240);
    p.squashX = 1.25;
    p.squashY = 0.78;

    callAudio('playHurt');
    triggerHitstop(game, 0.06);
    triggerShake(game, 7, 0.22);
    spawnParticles(game, p.x + p.w * 0.5, p.y + p.h * 0.5, {
      count: 16,
      color: PALETTE.crimson,
      speedMin: 80,
      speedMax: 260,
      life: 0.4,
      size: 3.5,
    });

    if (p.hp <= 0) {
      p.alive = false;
      p.vx = 0;
      p.vy = 0;
      spawnParticles(game, p.x + p.w * 0.5, p.y + p.h * 0.5, {
        count: 28,
        color: PALETTE.soulCyan,
        speedMin: 60,
        speedMax: 280,
        life: 0.75,
        size: 4,
      });
      if (game && typeof game.setState === 'function') {
        game.setState(STATE.DEAD);
      }
    }
    return true;
  }

  function respawnAtShrine(arg1, arg2) {
    let p = activePlayer;
    let shrine = arg1;

    // Support both respawnAtShrine(shrine) and respawnAtShrine(player, shrine)
    if (arg1 && typeof arg1.hp === 'number' && typeof arg1.maxHp === 'number') {
      p = arg1;
      shrine = arg2;
    }
    if (!p) return;

    if (shrine && typeof shrine.x === 'number' && typeof shrine.y === 'number') {
      // Shrines from level.shrines use bottom-center floor coordinates (have name/id/activated)
      if ('name' in shrine || 'id' in shrine || 'activated' in shrine) {
        p.shrineX = shrine.x - p.w * 0.5;
        p.shrineY = shrine.y - p.h;
      } else {
        p.shrineX = shrine.x;
        p.shrineY = shrine.y;
      }
    }

    p.x = p.shrineX;
    p.y = p.shrineY;
    p.vx = 0;
    p.vy = 0;
    p.hp = p.maxHp;
    p.soul = Math.max(p.soul, 0);
    p.alive = true;
    p.onGround = false;
    p.onWall = false;
    p.dashTimer = 0;
    p.dashCooldown = 0;
    p.canAirDash = true;
    p.slashTimer = 0;
    p.slashCooldown = 0;
    p.invulnTimer = 0.8;
    p.healTimer = 0;
    p.isHealing = false;
    p.coyoteTimer = 0;
    p.jumpBufferTimer = 0;
    p.wallJumpLockTimer = 0;
    p.dropThroughTimer = 0;
    p.squashX = 1;
    p.squashY = 1;
    p.afterimages = [];
    resetCloakPoints(p);
  }

  // ---------------------------------------------------------------------------
  // Grim Reaper Canvas Rendering
  // ---------------------------------------------------------------------------
  function drawCloakSilhouette(ctx, pts, cx, footY, facing, fillStyle, strokeStyle) {
    if (!pts || pts.length < 2) return;
    const tail = pts[pts.length - 1];

    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y - 3);
    for (let i = 1; i < pts.length; i++) {
      const prev = pts[i - 1];
      const curr = pts[i];
      const mx = (prev.x + curr.x) * 0.5;
      const my = (prev.y + curr.y) * 0.5;
      ctx.quadraticCurveTo(prev.x, prev.y, mx, my);
    }
    ctx.lineTo(tail.x - facing * 4, tail.y + 8);
    // Tattered jagged cloak hem
    ctx.lineTo(lerp(tail.x, cx, 0.32), tail.y + 3);
    ctx.lineTo(lerp(tail.x, cx, 0.56), footY + 1);
    ctx.lineTo(lerp(tail.x, cx, 0.78), footY - 4);
    ctx.lineTo(cx + facing * 6, footY);
    ctx.lineTo(cx + facing * 8, pts[0].y + 4);
    ctx.closePath();

    ctx.fillStyle = fillStyle;
    ctx.fill();
    if (strokeStyle) {
      ctx.strokeStyle = strokeStyle;
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
  }

  function drawScythe(ctx, x, y, angle, scaleX, glowIntensity, soulId) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scaleX, 1);
    ctx.rotate(angle);

    if (soulId && soulId !== 'reaper') {
      const soul = (ReaperGame.SOULS && ReaperGame.SOULS[soulId]) || {};
      const col = soul.color || PALETTE.soulCyan;
      ctx.shadowColor = col;
      ctx.shadowBlur = 10 + (glowIntensity || 0) * 8;
      ctx.lineCap = 'round';

      if (soulId === 'knight') {
        // Heavy Greatsword
        ctx.strokeStyle = '#9ec5ff';
        ctx.lineWidth = 7;
        ctx.beginPath(); ctx.moveTo(-6, 6); ctx.lineTo(26, -26); ctx.stroke();
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(-4, 4); ctx.lineTo(28, -28); ctx.stroke();
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(-10, -2); ctx.lineTo(2, 10); ctx.stroke();
      } else if (soulId === 'samurai') {
        // Katana
        ctx.strokeStyle = '#ff5268';
        ctx.lineWidth = 3.5;
        ctx.beginPath(); ctx.moveTo(-10, 10); ctx.quadraticCurveTo(10, -6, 30, -26); ctx.stroke();
        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(-8, 8); ctx.quadraticCurveTo(11, -7, 30, -26); ctx.stroke();
      } else if (soulId === 'swordsman') {
        // Duelist Sword
        ctx.strokeStyle = '#ffd166';
        ctx.lineWidth = 4.5;
        ctx.beginPath(); ctx.moveTo(-8, 8); ctx.lineTo(24, -24); ctx.stroke();
        ctx.strokeStyle = '#fffbeb';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(-6, 6); ctx.lineTo(24, -24); ctx.stroke();
      } else if (soulId === 'mage') {
        // Arcane Staff
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(-18, 16); ctx.lineTo(18, -18); ctx.stroke();
        ctx.fillStyle = '#7dd3fc';
        ctx.beginPath(); ctx.arc(20, -20, 6.5, 0, Math.PI * 2); ctx.fill();
      } else if (soulId === 'felon') {
        // Quick Dagger
        ctx.strokeStyle = '#4ade80';
        ctx.lineWidth = 3.5;
        ctx.beginPath(); ctx.moveTo(-2, 4); ctx.lineTo(14, -12); ctx.stroke();
        ctx.strokeStyle = '#dcfce7';
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(0, 2); ctx.lineTo(14, -12); ctx.stroke();
      } else if (soulId === 'nameless') {
        // Shadow Hand (no sword/blade)
        ctx.fillStyle = '#a78bfa';
        ctx.beginPath(); ctx.arc(4, -2, 5.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#1e1b4b';
        ctx.beginPath(); ctx.arc(4, -2, 3, 0, Math.PI * 2); ctx.fill();
      }

      ctx.restore();
      return;
    }

    // Dark iron / bone-inlaid shaft
    ctx.strokeStyle = '#1f2536';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-20, 14);
    ctx.lineTo(20, -18);
    ctx.stroke();

    ctx.strokeStyle = PALETTE.boneShadow;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-18, 12);
    ctx.lineTo(18, -16);
    ctx.stroke();

    // Rib-collar mount at blade join
    ctx.fillStyle = PALETTE.bone;
    ctx.beginPath();
    ctx.arc(19, -17, 3.2, 0, Math.PI * 2);
    ctx.fill();

    // Curved Death Scythe crescent blade
    ctx.save();
    if (glowIntensity > 0) {
      ctx.shadowColor = PALETTE.scytheGlow;
      ctx.shadowBlur = 10 * glowIntensity;
    }
    ctx.beginPath();
    ctx.moveTo(19, -19);
    ctx.quadraticCurveTo(38, -26, 44, -2);
    ctx.quadraticCurveTo(31, -13, 17, -14);
    ctx.closePath();
    ctx.fillStyle = PALETTE.scytheBlade;
    ctx.fill();

    // Razor glowing edge
    ctx.strokeStyle = PALETTE.scytheGlow;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(20, -19);
    ctx.quadraticCurveTo(38, -26, 44, -2);
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  function drawSlashSmear(ctx, p, camX, camY) {
    if (p.slashTimer <= 0) return;
    const progress = 1 - p.slashTimer / PHYSICS.SLASH_DURATION;
    const alpha = Math.sin((1 - progress) * Math.PI * 0.5) * 0.95;

    const cx = p.x + p.w * 0.5 - camX;
    const cy = p.y + p.h * 0.5 - camY;

    let baseAngle = 0;
    if (p.slashDir === 'left') baseAngle = Math.PI;
    else if (p.slashDir === 'up') baseAngle = -Math.PI * 0.5;
    else if (p.slashDir === 'down') baseAngle = Math.PI * 0.5;

    const radius = PHYSICS.SLASH_RANGE * 0.84;
    const sweep = Math.PI * 0.85;
    const startA = baseAngle - sweep * 0.52;
    const endA = baseAngle + sweep * 0.52;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // Outer spectral cyan crescent
    ctx.globalAlpha = alpha * 0.55;
    ctx.strokeStyle = PALETTE.soulCyan;
    ctx.lineWidth = 22 * (1 - progress * 0.45);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.86, startA, endA);
    ctx.stroke();

    // Inner violet wraith streak
    ctx.globalAlpha = alpha * 0.45;
    ctx.strokeStyle = PALETTE.wraithViolet;
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.68, startA + 0.15, endA - 0.15);
    ctx.stroke();

    // Razor white-steel leading crescent
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5 * (1 - progress * 0.3);
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.96, startA + 0.08, endA - 0.08);
    ctx.stroke();

    ctx.restore();
  }

  function render(ctx, camera, time, maybePlayer) {
    const p = maybePlayer || activePlayer;
    if (!p || !ctx) return;

    const camX = camera ? Math.floor(camera.x + (camera.shakeX || 0)) : 0;
    const camY = camera ? Math.floor(camera.y + (camera.shakeY || 0)) : 0;
    const t = typeof time === 'number' ? time : 0;

    // 1. Ghostly Shadow Dash Afterimages
    for (let i = 0; i < p.afterimages.length; i++) {
      const img = p.afterimages[i];
      const frac = clamp(img.life / img.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = frac * 0.48;
      const shiftedPts = img.cloakPoints.map((pt) => ({
        x: pt.x - camX,
        y: pt.y - camY,
      }));
      const icx = img.x + p.w * 0.5 - camX;
      const ifootY = img.y + p.h - camY;
      drawCloakSilhouette(
        ctx,
        shiftedPts,
        icx,
        ifootY,
        img.facing,
        PALETTE.wraithViolet,
        PALETTE.soulCyan
      );

      // Ghost hood & eye trail
      ctx.fillStyle = PALETTE.soulCyan;
      ctx.beginPath();
      ctx.arc(icx + img.facing * 2, img.y + 11 - camY, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (!p.alive) return;

    // Spectral Wings on double jump
    if (p.wingTimer > 0) {
      const wingAlpha = Math.min(1, p.wingTimer / 0.18);
      const flap = Math.sin((0.38 - p.wingTimer) * 22) * 0.35;
      const wx = p.x + p.w * 0.5 - camX;
      const wy = p.y + p.h * 0.42 - camY;
      ctx.save();
      ctx.globalAlpha = wingAlpha * 0.88;
      ctx.fillStyle = PALETTE.soulCyan;
      ctx.strokeStyle = PALETTE.wraithViolet;
      ctx.lineWidth = 2;
      ctx.shadowColor = PALETTE.soulCyan;
      ctx.shadowBlur = 14;
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.translate(wx + side * 4, wy);
        ctx.rotate(side * (-0.35 + flap));
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(side * 22, -24, side * 36, -10);
        ctx.quadraticCurveTo(side * 24, 4, side * 12, 12);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }

    // Invulnerability flicker
    if (p.invulnTimer > 0 && p.hitFlashTimer <= 0 && Math.floor(t * 24) % 2 === 1) {
      ctx.save();
      ctx.globalAlpha = 0.42;
    } else {
      ctx.save();
    }

    const screenPts = p.cloakPoints.map((pt) => ({
      x: pt.x - camX,
      y: pt.y - camY,
    }));

    const cx = p.x + p.w * 0.5 - camX;
    const footY = p.y + p.h - camY;
    const bob =
      p.onGround && Math.abs(p.vx) > 20
        ? Math.abs(Math.sin(p.runCycle)) * -2.5
        : Math.sin(t * 3.2) * 1.1;

    // 2. Healing Channel Aura
    if (p.isHealing || p.healSuccessFlash > 0) {
      const progress = p.isHealing ? clamp(p.healTimer / PHYSICS.HEAL_CHANNEL_TIME, 0, 1) : 1;
      const pulse = 0.7 + 0.3 * Math.sin(t * 18);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = (p.isHealing ? 0.35 + progress * 0.45 : p.healSuccessFlash * 1.4) * pulse;
      const grad = ctx.createRadialGradient(
        cx,
        footY - p.h * 0.5,
        4,
        cx,
        footY - p.h * 0.5,
        36 + progress * 16
      );
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.4, PALETTE.soulCyan);
      grad.addColorStop(1, 'rgba(78, 242, 210, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, footY - p.h * 0.5, 42 + progress * 14, 0, Math.PI * 2);
      ctx.fill();

      // Channeling rune ring
      ctx.strokeStyle = PALETTE.soulCyan;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, footY - p.h * 0.48, 24 + (1 - progress) * 10, -Math.PI * 0.5, -Math.PI * 0.5 + progress * Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 3. Flowing Multi-Segment Dark Cloak (world space points already offset by cam)
    const SOUL_STYLES = {
      reaper: { fill: PALETTE.cloakDark, trim: PALETTE.soulCyan },
      knight: { fill: '#1e293b', trim: '#9ec5ff' },
      samurai: { fill: '#2a0f18', trim: '#ff5268' },
      swordsman: { fill: '#1e2238', trim: '#ffd166' },
      mage: { fill: '#172554', trim: '#7dd3fc' },
      felon: { fill: '#0f2419', trim: '#4ade80' },
      nameless: { fill: '#1b1035', trim: '#a78bfa' },
    };
    const soulStyle = SOUL_STYLES[p.activeSoul] || SOUL_STYLES.reaper;
    const cloakTrimColor =
      p.dashTimer > 0 || p.soul >= PHYSICS.HEAL_COST
        ? soulStyle.trim
        : PALETTE.cloakTrim;
    drawCloakSilhouette(
      ctx,
      screenPts,
      cx,
      footY,
      p.facing,
      p.hitFlashTimer > 0 ? '#ffffff' : soulStyle.fill,
      cloakTrimColor
    );

    // Apply squash/stretch around feet for the Reaper's body, skull & hood
    ctx.save();
    ctx.translate(cx, footY);
    ctx.scale(p.squashX, p.squashY);

    // Subtle spectral shadow feet / stride wisps
    const stride = p.onGround && Math.abs(p.vx) > 20 ? Math.sin(p.runCycle) * 5 : 0;
    ctx.fillStyle = PALETTE.cloakMid;
    ctx.beginPath();
    ctx.ellipse(-4 + stride, -2, 4, 2.5, 0, 0, Math.PI * 2);
    ctx.ellipse(4 - stride, -2, 4, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Inner Reaper mantle / rib-robe
    ctx.fillStyle = p.hitFlashTimer > 0 ? '#ffffff' : PALETTE.cloakMid;
    ctx.beginPath();
    ctx.moveTo(-9, -p.h + 15 + bob);
    ctx.lineTo(9, -p.h + 15 + bob);
    ctx.lineTo(11, -5);
    ctx.lineTo(5, -1);
    ctx.lineTo(0, -6);
    ctx.lineTo(-6, -1);
    ctx.lineTo(-11, -5);
    ctx.closePath();
    ctx.fill();

    // Subtle chest rib markings
    ctx.strokeStyle = PALETTE.boneShadow;
    ctx.lineWidth = 1.2;
    for (let r = 0; r < 3; r++) {
      const ry = -p.h + 22 + r * 4.5 + bob;
      ctx.beginPath();
      ctx.moveTo(-4 + p.facing * 1.5, ry);
      ctx.lineTo(4 + p.facing * 1.5, ry);
      ctx.stroke();
    }

    // 4. Deep Gothic Hood + Glowing Pale Skull Visage
    const headY = -p.h + 11 + bob;
    ctx.save();
    ctx.translate(0, headY);

    // Pointed cowl silhouette
    ctx.fillStyle = p.hitFlashTimer > 0 ? '#ffffff' : PALETTE.cloakDark;
    ctx.strokeStyle = cloakTrimColor;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-p.facing * 11, -2);
    ctx.quadraticCurveTo(-p.facing * 13, -13, -p.facing * 2, -15);
    ctx.quadraticCurveTo(p.facing * 10, -14, p.facing * 11, -3);
    ctx.lineTo(p.facing * 9, 8);
    ctx.lineTo(-p.facing * 8, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Hood interior void
    ctx.fillStyle = '#040509';
    ctx.beginPath();
    ctx.ellipse(p.facing * 2.5, 0, 7, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Pale skull visage
    ctx.fillStyle = p.hitFlashTimer > 0 ? '#ffffff' : PALETTE.bone;

    // Soul-specific headgear / crest
    if (p.activeSoul === 'knight') {
      ctx.fillStyle = '#9ec5ff';
      ctx.fillRect(-5, -13, 10, 4);
    } else if (p.activeSoul === 'samurai') {
      ctx.strokeStyle = '#ff5268';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-6, -9); ctx.lineTo(0, -16); ctx.lineTo(6, -9);
      ctx.stroke();
    } else if (p.activeSoul === 'swordsman') {
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(-8, -9, 16, 3);
    } else if (p.activeSoul === 'mage') {
      ctx.fillStyle = '#172554';
      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-11, -7); ctx.lineTo(0, -21); ctx.lineTo(11, -7);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
    } else if (p.activeSoul === 'felon') {
      ctx.fillStyle = '#4ade80';
      ctx.fillRect(-7, 4, 14, 4);
    } else if (p.activeSoul === 'nameless') {
      ctx.strokeStyle = '#a78bfa';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, -11, 7, Math.PI, 0);
      ctx.stroke();
    }
    ctx.fillStyle = p.hitFlashTimer > 0 ? '#ffffff' : PALETTE.bone;
    ctx.beginPath();
    ctx.arc(p.facing * 3.2, -1, 5.4, Math.PI * 0.95, Math.PI * 2.05);
    ctx.lineTo(p.facing * 7.2, 4.5);
    ctx.lineTo(p.facing * 1.2, 5.2);
    ctx.lineTo(-p.facing * 1.5, 2.5);
    ctx.closePath();
    ctx.fill();

    // Jaw teeth notch shadow
    ctx.fillStyle = PALETTE.boneShadow;
    ctx.fillRect(p.facing > 0 ? 1.5 : -5.5, 3.2, 4, 1.4);

    // Haunting glowing cyan/white eyes
    ctx.save();
    ctx.shadowColor = PALETTE.soulCyan;
    ctx.shadowBlur = 9;
    ctx.fillStyle = PALETTE.soulCyan;
    ctx.beginPath();
    ctx.ellipse(p.facing * 5.2, -0.8, 2.1, 1.5, p.facing * -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(p.facing * 5.4, -0.8, 0.9, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.restore(); // end head

    // 5. Death Scythe (ready stance or dynamic slash swing)
    let scytheAngle = -0.35;
    let scytheOffX = -p.facing * 4;
    let scytheOffY = -p.h * 0.45 + bob;
    let glow = p.soul >= PHYSICS.CAST_COST ? 0.65 : 0.2;

    if (p.slashTimer > 0) {
      const prog = 1 - p.slashTimer / PHYSICS.SLASH_DURATION;
      glow = 1.3;
      if (p.slashDir === 'up') {
        scytheOffX = p.facing * 2;
        scytheOffY = -p.h * 0.65;
        scytheAngle = lerp(-2.3, -0.4, prog);
      } else if (p.slashDir === 'down') {
        scytheOffX = p.facing * 2;
        scytheOffY = -p.h * 0.28;
        scytheAngle = lerp(0.5, 2.3, prog);
      } else {
        scytheOffX = p.facing * 8;
        scytheOffY = -p.h * 0.48;
        scytheAngle = lerp(-1.25, 1.05, prog);
      }
    } else if (p.isHealing) {
      scytheAngle = -1.2;
      scytheOffX = -p.facing * 9;
    } else if (p.onWall) {
      scytheAngle = 0.4;
      scytheOffX = -p.facing * 6;
    }

    drawScythe(ctx, scytheOffX, scytheOffY, scytheAngle, p.facing, glow, p.activeSoul);

    ctx.restore(); // end squash/stretch body

    // 6. Dramatic Crescent Smear Arc during Scythe Slash
    drawSlashSmear(ctx, p, camX, camY);

    ctx.restore(); // end player render
  }

  ReaperGame.Player = {
    createPlayer,
    update,
    damage,
    respawnAtShrine,
    render,
    getSlashHitbox,
  };
})(window);
