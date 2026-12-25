(function (global) {
  'use strict';

  const ReaperGame = (global.ReaperGame = global.ReaperGame || {});

  function getRefs() {
    return {
      CONFIG: ReaperGame.CONFIG,
      STATE: ReaperGame.STATE,
      TILES: ReaperGame.TILES,
      PALETTE: ReaperGame.PALETTE,
      PHYSICS: ReaperGame.PHYSICS,
      Audio: ReaperGame.Audio,
      Player: ReaperGame.Player,
    };
  }

  function worldCall(game, method, ...args) {
    if (game && game.world && typeof game.world[method] === 'function') {
      return game.world[method](...args);
    }
    if (ReaperGame.World && typeof ReaperGame.World[method] === 'function') {
      return ReaperGame.World[method](...args);
    }
    return undefined;
  }

  function audioCall(method, ...args) {
    if (ReaperGame.Audio && typeof ReaperGame.Audio[method] === 'function') {
      return ReaperGame.Audio[method](...args);
    }
    return undefined;
  }

  function aabbOverlap(a, b, padA, padB) {
    const pa = padA || 0;
    const pb = padB || 0;
    return (
      a.x + pa < b.x + b.w - pb &&
      a.x + a.w - pa > b.x + pb &&
      a.y + pa < b.y + b.h - pb &&
      a.y + a.h - pa > b.y + pb
    );
  }

  function isSolidOrLockedGate(level, col, row) {
    if (!level) return false;
    if (typeof level.isSolidAt === 'function' && level.isSolidAt(col, row)) {
      return true;
    }
    if (typeof level.getTile === 'function') {
      const tile = level.getTile(col, row);
      if (tile === ReaperGame.TILES.STONE || tile === ReaperGame.TILES.BRICK) {
        return true;
      }
      if (tile === ReaperGame.TILES.GATE && level.bossGateLocked) {
        return true;
      }
    }
    return false;
  }

  function isGroundSupportAt(level, col, row) {
    if (!level) return false;
    if (isSolidOrLockedGate(level, col, row)) return true;
    if (typeof level.isOneWayAt === 'function' && level.isOneWayAt(col, row)) {
      return true;
    }
    if (typeof level.getTile === 'function' && level.getTile(col, row) === ReaperGame.TILES.PLATFORM) {
      return true;
    }
    return false;
  }

  function snapToFloor(level, x, y, w, h) {
    if (!level || !level.tileSize) return y;
    const ts = level.tileSize;
    const leftCol = Math.floor((x + 3) / ts);
    const rightCol = Math.floor((x + w - 3) / ts);

    // If bottom is embedded in solid tiles, lift up to surface.
    let testY = y;
    for (let i = 0; i < 4; i++) {
      const footRow = Math.floor((testY + h - 1) / ts);
      let embedded = false;
      for (let c = leftCol; c <= rightCol; c++) {
        if (isSolidOrLockedGate(level, c, footRow)) {
          embedded = true;
          break;
        }
      }
      if (!embedded) break;
      testY = footRow * ts - h;
    }

    // If resting slightly above a floor (within 64px), settle cleanly onto it.
    const startRow = Math.floor((testY + h) / ts);
    for (let r = startRow; r <= startRow + 2; r++) {
      for (let c = leftCol; c <= rightCol; c++) {
        if (isGroundSupportAt(level, c, r)) {
          const floorY = r * ts - h;
          if (floorY >= testY - 4 && floorY - testY <= ts * 1.6) {
            return floorY;
          }
        }
      }
    }
    return testY;
  }

  function moveHorizontal(entity, dx, level) {
    entity.x += dx;
    if (!level) return false;
    const ts = level.tileSize || 40;
    const topRow = Math.floor((entity.y + 3) / ts);
    const botRow = Math.floor((entity.y + entity.h - 3) / ts);
    let hitWall = false;

    if (dx > 0) {
      const rightCol = Math.floor((entity.x + entity.w) / ts);
      for (let r = topRow; r <= botRow; r++) {
        if (isSolidOrLockedGate(level, rightCol, r)) {
          entity.x = rightCol * ts - entity.w - 0.01;
          hitWall = true;
          break;
        }
      }
    } else if (dx < 0) {
      const leftCol = Math.floor(entity.x / ts);
      for (let r = topRow; r <= botRow; r++) {
        if (isSolidOrLockedGate(level, leftCol, r)) {
          entity.x = (leftCol + 1) * ts + 0.01;
          hitWall = true;
          break;
        }
      }
    }
    return hitWall;
  }

  function moveVertical(entity, dy, level) {
    const prevBottom = entity.y + entity.h;
    entity.y += dy;
    entity.onGround = false;
    if (!level) return false;

    const ts = level.tileSize || 40;
    const leftCol = Math.floor((entity.x + 3) / ts);
    const rightCol = Math.floor((entity.x + entity.w - 3) / ts);
    let hitVert = false;

    if (dy >= 0) {
      const botRow = Math.floor((entity.y + entity.h) / ts);
      for (let c = leftCol; c <= rightCol; c++) {
        if (isSolidOrLockedGate(level, c, botRow)) {
          entity.y = botRow * ts - entity.h;
          entity.vy = 0;
          entity.onGround = true;
          hitVert = true;
          break;
        }
        const isOneWay =
          (typeof level.isOneWayAt === 'function' && level.isOneWayAt(c, botRow)) ||
          (typeof level.getTile === 'function' && level.getTile(c, botRow) === ReaperGame.TILES.PLATFORM);
        if (isOneWay && prevBottom <= botRow * ts + 6) {
          entity.y = botRow * ts - entity.h;
          entity.vy = 0;
          entity.onGround = true;
          hitVert = true;
          break;
        }
      }
    } else {
      const topRow = Math.floor(entity.y / ts);
      for (let c = leftCol; c <= rightCol; c++) {
        if (isSolidOrLockedGate(level, c, topRow)) {
          entity.y = (topRow + 1) * ts + 0.01;
          entity.vy = 0;
          hitVert = true;
          break;
        }
      }
    }
    return hitVert;
  }

  function hasLedgeAhead(entity, dir, level) {
    if (!level) return false;
    const ts = level.tileSize || 40;
    const probeX = dir > 0 ? entity.x + entity.w + 6 : entity.x - 6;
    const col = Math.floor(probeX / ts);
    const footRow = Math.floor((entity.y + entity.h + 4) / ts);
    return !isGroundSupportAt(level, col, footRow);
  }

  function hasWallAhead(entity, dir, level, dist) {
    if (!level) return false;
    const ts = level.tileSize || 40;
    const probeX = dir > 0 ? entity.x + entity.w + (dist || 4) : entity.x - (dist || 4);
    const col = Math.floor(probeX / ts);
    const topRow = Math.floor((entity.y + 4) / ts);
    const botRow = Math.floor((entity.y + entity.h - 4) / ts);
    for (let r = topRow; r <= botRow; r++) {
      if (isSolidOrLockedGate(level, col, r)) return true;
    }
    return false;
  }

  function createUrn(spawn, index, level) {
    const w = 24;
    const h = 30;
    // level.urns provides bottom-center { x, y } on floor surface
    const x = spawn.x - w * 0.5;
    const y = snapToFloor(level, x, spawn.y - h, w, h);

    return {
      id: 'urn_' + index,
      x,
      y,
      w,
      h,
      hp: 1,
      broken: false,
      countedBroken: false,
      glowPhase: index * 1.37,
      takeDamage(amount, knockX, knockY, game) {
        if (this.broken) return false;
        this.hp -= amount || 1;
        if (this.hp <= 0) {
          this.broken = true;
          audioCall('playUrnBreak');
          const cx = this.x + this.w * 0.5;
          const cy = this.y + this.h * 0.5;
          worldCall(game, 'spawnParticles', cx, cy, {
            count: 14,
            color: [ReaperGame.PALETTE.soulCyan, '#8ef9e6', '#2e445e'],
            speedMin: 60,
            speedMax: 220,
            sizeMin: 2,
            sizeMax: 5,
            lifeMin: 0.28,
            lifeMax: 0.65,
            gravity: 420,
          });
          worldCall(game, 'addShockwave', {
            x: cx,
            y: cy,
            maxRadius: 34,
            color: ReaperGame.PALETTE.soulCyan,
            duration: 0.26,
          });
        }
        return true;
      },
    };
  }

  function createEnemy(spawn, index, level) {
    const type = spawn.type || 'crawler';
    const isWisp = type === 'wisp';
    const isKnight = type === 'knight';
    const w = isKnight ? 34 : isWisp ? 28 : 34;
    const h = isKnight ? 58 : isWisp ? 32 : 24;
    const maxHp = isKnight ? 5 : 3;
    // Ground spawns are bottom-center { x, y }; wisp spawns are center { x, y }
    const x = spawn.x - w * 0.5;
    const y = isWisp ? spawn.y - h * 0.5 : snapToFloor(level, x, spawn.y - h, w, h);

    const enemy = {
      id: type + '_' + index,
      type,
      x,
      y,
      spawnX: x,
      spawnY: y,
      w,
      h,
      vx: 0,
      vy: 0,
      hp: maxHp,
      maxHp,
      facing: isKnight ? -1 : index % 2 === 0 ? 1 : -1,
      alive: true,
      countedKill: false,
      onGround: false,
      flashTimer: 0,
      shieldFlashTimer: 0,
      state: isWisp ? 'hover' : 'patrol',
      stateTimer: 0,
      attackCooldown: isWisp ? 1.2 + (index % 3) * 0.45 : 0.6,
      animTime: index * 0.85,
      bobPhase: index * 1.4,
      knockTimer: 0,

      takeDamage(amount, knockX, knockY, game) {
        if (!this.alive) return false;
        const dmg = amount != null ? amount : 1;
        const player = game && game.player;

        if (this.type === 'knight') {
          const kCenterY = this.y + this.h * 0.5;
          const kCenterX = this.x + this.w * 0.5;
          const pBottom = player ? player.y + player.h : Infinity;
          const isPogoOrAbove =
            (knockY && knockY > 0) ||
            (player && player.slashTimer > 0 && player.slashDir === 'down' && pBottom <= this.y + this.h * 0.65) ||
            (player && pBottom <= this.y + 18);

          if (!isPogoOrAbove) {
            let hitFromLeft = false;
            if (knockX && knockX !== 0) {
              hitFromLeft = knockX > 0;
            } else if (player) {
              hitFromLeft = player.x + player.w * 0.5 < kCenterX;
            }
            const frontalHit =
              (this.facing === -1 && hitFromLeft) ||
              (this.facing === 1 && !hitFromLeft);

            if (frontalHit) {
              this.shieldFlashTimer = 0.2;
              this.vx = (knockX || 0) * 0.25;
              this.knockTimer = 0.1;
              const shieldX = this.facing === 1 ? this.x + this.w : this.x;
              const shieldY = this.y + this.h * 0.48;
              worldCall(game, 'spawnParticles', shieldX, shieldY, {
                count: 10,
                color: [ReaperGame.PALETTE.amber, ReaperGame.PALETTE.bone, '#ffffff'],
                speedMin: 110,
                speedMax: 290,
                sizeMin: 2,
                sizeMax: 4,
                lifeMin: 0.16,
                lifeMax: 0.34,
                gravity: 340,
              });
              worldCall(game, 'addShockwave', {
                x: shieldX,
                y: shieldY,
                maxRadius: 24,
                color: ReaperGame.PALETTE.amber,
                duration: 0.18,
              });
              worldCall(game, 'triggerShake', 2.5, 0.08);
              audioCall('playHit');
              return false;
            }
          }
        }

        this.hp -= dmg;
        this.flashTimer = 0.14;
        this.knockTimer = 0.16;

        const kx = knockX || 0;
        const ky = knockY || 0;
        if (this.type === 'knight') {
          this.vx = kx * 0.55;
          if (this.onGround && ky < 0) this.vy = ky * 0.4;
        } else if (this.type === 'wisp') {
          this.vx = kx * 0.85;
          this.vy = ky !== 0 ? ky * 0.6 : -60;
        } else {
          this.vx = kx * 0.85;
          if (this.onGround) this.vy = Math.min(this.vy, -135);
        }

        const cx = this.x + this.w * 0.5;
        const cy = this.y + this.h * 0.5;
        const burstColor =
          this.type === 'wisp' ? ReaperGame.PALETTE.wraithViolet : ReaperGame.PALETTE.soulCyan;

        worldCall(game, 'spawnParticles', cx, cy, {
          count: 10,
          color: [burstColor, ReaperGame.PALETTE.bone, '#ffffff'],
          speedMin: 70,
          speedMax: 230,
          sizeMin: 2,
          sizeMax: 4,
          lifeMin: 0.18,
          lifeMax: 0.45,
          gravity: 260,
        });
        audioCall('playHit');

        if (this.hp <= 0) {
          this.alive = false;
          this.hp = 0;
          worldCall(game, 'triggerHitstop', 0.035);
          worldCall(game, 'triggerShake', 3.5, 0.12);
          worldCall(game, 'spawnParticles', cx, cy, {
            count: 22,
            color: [burstColor, ReaperGame.PALETTE.bone, '#ffffff'],
            speedMin: 80,
            speedMax: 300,
            sizeMin: 2.5,
            sizeMax: 6,
            lifeMin: 0.25,
            lifeMax: 0.65,
            gravity: 300,
          });
          worldCall(game, 'addShockwave', {
            x: cx,
            y: cy,
            maxRadius: 42,
            color: burstColor,
            duration: 0.28,
          });
        }
        return true;
      },
    };

    return enemy;
  }

  function createBoss(spawn, level) {
    if (!spawn) return null;
    const w = 58;
    const h = 86;
    const x = spawn.x - w * 0.5;
    const y = snapToFloor(level, x, spawn.y - h, w, h);

    return {
      id: 'boss_warden',
      name: 'THE FALLEN WARDEN',
      x,
      y,
      w,
      h,
      vx: 0,
      vy: 0,
      hp: 28,
      maxHp: 28,
      facing: -1,
      alive: true,
      activated: false,
      phase: 1,
      phase2: false,
      dying: false,
      deathTimer: 0,
      deathBurstAccum: 0,
      onGround: true,
      flashTimer: 0,
      state: 'dormant', // dormant, intro, idle, dash_windup, dash, slam_jump, slam_land, volley_windup, recover
      stateTimer: 0,
      lastAttack: '',
      attackIndex: 0,
      afterimages: [],
      animTime: 0,
      auraTimer: 0,
      slamLanded: false,

      takeDamage(amount, knockX, knockY, game) {
        if (!this.alive || this.dying) return false;
        const dmg = amount != null ? amount : 1;
        this.hp -= dmg;
        this.flashTimer = 0.12;

        // Slight knockback only when idle/recovering so attacks stay crisp
        if (this.state === 'idle' || this.state === 'recover') {
          this.vx += (knockX || 0) * 0.18;
        }

        const cx = this.x + this.w * 0.5;
        const cy = this.y + this.h * 0.45;
        const hitColor = this.phase2 ? ReaperGame.PALETTE.wraithViolet : ReaperGame.PALETTE.crimson;
        worldCall(game, 'spawnParticles', cx, cy, {
          count: 10,
          color: [hitColor, ReaperGame.PALETTE.soulCyan, ReaperGame.PALETTE.bone],
          speedMin: 80,
          speedMax: 240,
          sizeMin: 2,
          sizeMax: 5,
          lifeMin: 0.2,
          lifeMax: 0.45,
          gravity: 220,
        });
        audioCall('playHit');

        if (!this.phase2 && this.hp > 0 && this.hp <= this.maxHp * 0.5) {
          this.phase2 = true;
          this.phase = 2;
          audioCall('playBossRoar');
          worldCall(game, 'triggerShake', 6, 0.35);
          worldCall(game, 'addShockwave', {
            x: cx,
            y: cy,
            maxRadius: 120,
            color: ReaperGame.PALETTE.wraithViolet,
            duration: 0.45,
          });
          worldCall(game, 'spawnParticles', cx, cy, {
            count: 28,
            color: [ReaperGame.PALETTE.wraithViolet, ReaperGame.PALETTE.crimson, '#ffffff'],
            speedMin: 120,
            speedMax: 340,
            sizeMin: 3,
            sizeMax: 6,
            lifeMin: 0.35,
            lifeMax: 0.75,
            gravity: 100,
          });
        }

        if (this.hp <= 0) {
          this.hp = 0;
          this.alive = false;
          this.dying = true;
          this.deathTimer = 1.4;
          this.deathBurstAccum = 0;
          this.vx = 0;
          this.vy = 0;
          if (game && game.level) {
            game.level.bossDefeated = true;
            game.level.bossGateLocked = false;
          }
          if (game && game.entities && Array.isArray(game.entities.projectiles)) {
            game.entities.projectiles = game.entities.projectiles.filter(
              (p) => p.owner === 'player'
            );
          }
          worldCall(game, 'triggerHitstop', 0.08);
          worldCall(game, 'triggerShake', 9, 0.75);
          worldCall(game, 'addShockwave', {
            x: cx,
            y: cy,
            maxRadius: 170,
            color: ReaperGame.PALETTE.soulCyan,
            duration: 0.6,
          });
          audioCall('playVictory');
        }
        return true;
      },
    };
  }

  function updateUrns(entities, dt) {
    const urns = entities.urns;
    for (let i = 0; i < urns.length; i++) {
      const u = urns[i];
      u.glowPhase += dt * 2.8;
      if (u.broken && !u.countedBroken) {
        u.countedBroken = true;
        entities.stats.urnsBroken += 1;
      }
    }
  }

  function updateCrawler(e, dt, game, player) {
    const { PHYSICS } = getRefs();
    e.vy = Math.min(PHYSICS.MAX_FALL_SPEED, e.vy + PHYSICS.GRAVITY * dt);

    if (e.knockTimer > 0) {
      e.vx *= Math.pow(0.05, dt);
    } else if (e.state === 'telegraph') {
      e.vx = 0;
      e.stateTimer -= dt;
      if (e.stateTimer <= 0) {
        e.state = 'lunge';
        e.stateTimer = 0.34;
        e.vx = e.facing * 235;
      }
    } else if (e.state === 'lunge') {
      e.stateTimer -= dt;
      if (
        e.onGround &&
        (hasWallAhead(e, e.facing, game.level, 5) || hasLedgeAhead(e, e.facing, game.level))
      ) {
        e.vx = 0;
        e.state = 'patrol';
        e.attackCooldown = 0.75;
      } else if (e.stateTimer <= 0) {
        e.state = 'patrol';
        e.attackCooldown = 0.8;
      }
    } else {
      // Patrol
      e.vx = e.facing * 76;
      if (e.onGround) {
        if (hasWallAhead(e, e.facing, game.level, 5) || hasLedgeAhead(e, e.facing, game.level)) {
          e.facing *= -1;
          e.vx = e.facing * 76;
        }
      }

      if (e.attackCooldown > 0) {
        e.attackCooldown -= dt;
      } else if (player && player.alive && e.onGround) {
        const dx = player.x + player.w * 0.5 - (e.x + e.w * 0.5);
        const dy = Math.abs(player.y + player.h * 0.5 - (e.y + e.h * 0.5));
        if (Math.abs(dx) < 155 && Math.abs(dx) > 18 && dy < 38) {
          const dir = dx >= 0 ? 1 : -1;
          if (!hasLedgeAhead(e, dir, game.level) && !hasWallAhead(e, dir, game.level, 14)) {
            e.facing = dir;
            e.state = 'telegraph';
            e.stateTimer = 0.22;
            e.vx = 0;
          }
        }
      }
    }

    const hitWall = moveHorizontal(e, e.vx * dt, game.level);
    if (hitWall && e.state === 'patrol' && e.knockTimer <= 0) {
      e.facing *= -1;
    }
    moveVertical(e, e.vy * dt, game.level);
  }

  function updateWisp(e, dt, game, player) {
    e.bobPhase += dt * 3.2;
    const cx = e.x + e.w * 0.5;
    const cy = e.y + e.h * 0.5;

    if (e.knockTimer > 0) {
      e.vx *= Math.pow(0.06, dt);
      e.vy *= Math.pow(0.06, dt);
    } else if (player && player.alive) {
      const px = player.x + player.w * 0.5;
      const py = player.y + player.h * 0.5;
      const dx = px - cx;
      const dy = py - 54 - cy;
      const dist = Math.hypot(dx, dy);

      if (dist < 460) {
        e.facing = dx >= 0 ? 1 : -1;

        if (e.state === 'charge') {
          e.vx *= Math.pow(0.08, dt);
          e.vy *= Math.pow(0.08, dt);
          e.stateTimer -= dt;
          if (e.stateTimer <= 0) {
            // Fire glowing violet soul orb
            const aimX = px - cx;
            const aimY = py - cy;
            const aimLen = Math.hypot(aimX, aimY) || 1;
            const speed = 245;
            game.entities.projectiles.push({
              owner: 'enemy',
              kind: 'wisp_orb',
              x: cx,
              y: cy,
              vx: (aimX / aimLen) * speed,
              vy: (aimY / aimLen) * speed,
              radius: 8,
              damage: 1,
              life: 2.8,
              gravity: 0,
              hitIds: new Set(),
            });
            worldCall(game, 'spawnParticles', cx, cy, {
              count: 8,
              color: [ReaperGame.PALETTE.wraithViolet, '#ffffff'],
              speedMin: 40,
              speedMax: 130,
              sizeMin: 2,
              sizeMax: 4,
              lifeMin: 0.15,
              lifeMax: 0.35,
              gravity: 0,
            });
            e.state = 'hover';
            e.attackCooldown = 2.35;
          }
        } else {
          // Drift smoothly while keeping optimal mid-range distance
          let targetVx = 0;
          let targetVy = Math.sin(e.bobPhase) * 24;

          if (Math.abs(dx) > 225) {
            targetVx = Math.sign(dx) * 88;
          } else if (Math.abs(dx) < 115) {
            targetVx = -Math.sign(dx || 1) * 78;
          }
          targetVy += Math.max(-70, Math.min(70, dy * 1.4));

          e.vx += (targetVx - e.vx) * Math.min(1, dt * 4.5);
          e.vy += (targetVy - e.vy) * Math.min(1, dt * 4.5);

          e.attackCooldown -= dt;
          if (e.attackCooldown <= 0 && dist < 410) {
            e.state = 'charge';
            e.stateTimer = 0.56;
          }
        }
      } else {
        e.vx += (0 - e.vx) * Math.min(1, dt * 3);
        e.vy += (Math.sin(e.bobPhase) * 20 - e.vy) * Math.min(1, dt * 3);
        e.state = 'hover';
      }
    }

    const hitH = moveHorizontal(e, e.vx * dt, game.level);
    if (hitH) e.vx *= -0.4;
    const hitV = moveVertical(e, e.vy * dt, game.level);
    if (hitV) e.vy *= -0.4;
    e.onGround = false;
  }

  function updateKnight(e, dt, game, player) {
    const { PHYSICS } = getRefs();
    e.vy = Math.min(PHYSICS.MAX_FALL_SPEED, e.vy + PHYSICS.GRAVITY * dt);

    if (e.knockTimer > 0) {
      e.vx *= Math.pow(0.05, dt);
    } else if (e.state === 'windup') {
      e.vx = 0;
      e.stateTimer -= dt;
      if (e.stateTimer <= 0) {
        e.state = 'cleave';
        e.stateTimer = 0.18;
        e.vx = e.facing * 185;
        e.cleaveDealt = false;
        worldCall(game, 'addSlashArc', {
          x: e.x + e.w * 0.5 + e.facing * 26,
          y: e.y + e.h * 0.48,
          dir: e.facing > 0 ? 'right' : 'left',
          color: ReaperGame.PALETTE.crimson,
          radius: 50,
          duration: 0.18,
        });
      }
    } else if (e.state === 'cleave') {
      e.stateTimer -= dt;
      if (e.onGround && hasLedgeAhead(e, e.facing, game.level)) {
        e.vx = 0;
      }
      if (!e.cleaveDealt && player && player.alive) {
        const reach = 52;
        const cleaveBox = {
          x: e.facing === 1 ? e.x + e.w * 0.5 : e.x + e.w * 0.5 - reach,
          y: e.y + 6,
          w: reach,
          h: e.h - 10,
        };
        if (aabbOverlap(cleaveBox, player, 0, 2)) {
          e.cleaveDealt = true;
          if (ReaperGame.Player && typeof ReaperGame.Player.damage === 'function') {
            ReaperGame.Player.damage(1, e.facing * 290, game);
          }
        }
      }
      if (e.stateTimer <= 0) {
        e.state = 'recover';
        e.stateTimer = 0.55;
        e.vx = 0;
      }
    } else if (e.state === 'recover') {
      e.vx *= Math.pow(0.04, dt);
      e.stateTimer -= dt;
      if (e.stateTimer <= 0) {
        e.state = 'patrol';
        e.attackCooldown = 0.45;
      }
    } else {
      if (e.attackCooldown > 0) e.attackCooldown -= dt;

      let aggro = false;
      if (player && player.alive) {
        const dx = player.x + player.w * 0.5 - (e.x + e.w * 0.5);
        const dy = Math.abs(player.y + player.h - (e.y + e.h));
        if (Math.abs(dx) < 280 && dy < 90) {
          aggro = true;
          const targetDir = dx >= 0 ? 1 : -1;
          // Slight turn delay only if very close? Immediate face player makes shield gameplay clean
          e.facing = targetDir;

          if (Math.abs(dx) < 76 && dy < 60 && e.attackCooldown <= 0 && e.onGround) {
            e.state = 'windup';
            e.stateTimer = 0.48;
            e.vx = 0;
          } else if (Math.abs(dx) > 46) {
            if (!hasLedgeAhead(e, e.facing, game.level) && !hasWallAhead(e, e.facing, game.level, 5)) {
              e.vx = e.facing * 86;
            } else {
              e.vx = 0;
            }
          } else {
            e.vx = 0;
          }
        }
      }

      if (!aggro) {
        e.vx = e.facing * 52;
        if (
          e.onGround &&
          (hasWallAhead(e, e.facing, game.level, 5) || hasLedgeAhead(e, e.facing, game.level))
        ) {
          e.facing *= -1;
          e.vx = e.facing * 52;
        }
      }
    }

    const hitWall = moveHorizontal(e, e.vx * dt, game.level);
    if (hitWall && e.state === 'patrol' && e.knockTimer <= 0) {
      e.facing *= -1;
    }
    moveVertical(e, e.vy * dt, game.level);
  }

  function chooseBossAttack(boss) {
    const pool = boss.phase2
      ? ['dash', 'slam', 'volley', 'volley', 'dash', 'slam']
      : ['dash', 'slam', 'dash', 'volley', 'slam'];

    for (let i = 0; i < pool.length; i++) {
      const candidate = pool[(boss.attackIndex + i) % pool.length];
      if (candidate !== boss.lastAttack) {
        boss.attackIndex = (boss.attackIndex + i + 1) % pool.length;
        boss.lastAttack = candidate;
        return candidate;
      }
    }
    boss.attackIndex = (boss.attackIndex + 1) % pool.length;
    boss.lastAttack = pool[0];
    return pool[0];
  }

  function clampBossToArena(boss, level) {
    if (!level || !level.bossArenaBounds) return false;
    const minX = level.bossArenaBounds.minX + 6;
    const maxX = level.bossArenaBounds.maxX - boss.w - 6;
    if (boss.x < minX) {
      boss.x = minX;
      return true;
    }
    if (boss.x > maxX) {
      boss.x = maxX;
      return true;
    }
    return false;
  }

  function updateBoss(boss, dt, game, player) {
    if (!boss) return;
    const { PHYSICS, STATE, PALETTE } = getRefs();
    boss.animTime += dt;
    if (boss.flashTimer > 0) boss.flashTimer = Math.max(0, boss.flashTimer - dt);

    // Fade afterimages
    for (let i = boss.afterimages.length - 1; i >= 0; i--) {
      boss.afterimages[i].alpha -= dt * 4.5;
      if (boss.afterimages[i].alpha <= 0) {
        boss.afterimages.splice(i, 1);
      }
    }

    // Death sequence
    if (boss.dying) {
      boss.deathTimer -= dt;
      boss.deathBurstAccum += dt;
      if (boss.deathBurstAccum >= 0.12) {
        boss.deathBurstAccum = 0;
        const bx = boss.x + Math.random() * boss.w;
        const by = boss.y + Math.random() * boss.h;
        worldCall(game, 'spawnParticles', bx, by, {
          count: 14,
          color: [PALETTE.soulCyan, PALETTE.wraithViolet, PALETTE.bone, '#ffffff'],
          speedMin: 90,
          speedMax: 320,
          sizeMin: 3,
          sizeMax: 6,
          lifeMin: 0.25,
          lifeMax: 0.65,
          gravity: 140,
        });
        worldCall(game, 'addShockwave', {
          x: bx,
          y: by,
          maxRadius: 68,
          color: Math.random() > 0.5 ? PALETTE.soulCyan : PALETTE.wraithViolet,
          duration: 0.35,
        });
      }
      if (boss.deathTimer <= 0) {
        boss.dying = false;
        if (game.level) {
          game.level.bossGateLocked = false;
        }
        game.loreText = {
          title: 'SANCTUM SEAL SHATTERS',
          text: 'The eastern gate is open. Ascend into the Abyssal Spire!',
        };
      }
      return;
    }

    // Handle external reset from main.js reawakenAtShrine()
    if (!boss.activated && !boss.dying && game.level && !game.level.bossDefeated) {
      boss.alive = true;
      boss.phase2 = false;
      boss.phase = 1;
      boss.state = 'dormant';
      boss.afterimages.length = 0;
      if (game.level.bossSpawn && boss.y + boss.h > game.level.bossSpawn.y + 2) {
        boss.x = game.level.bossSpawn.x - boss.w * 0.5;
        boss.y = snapToFloor(game.level, boss.x, game.level.bossSpawn.y - boss.h, boss.w, boss.h);
      }
    }

    if (!boss.alive) return;

    // Trigger check
    if (!boss.activated && player && player.alive && game.level && !game.level.bossDefeated) {
      const triggerX = game.level.bossTriggerX != null ? game.level.bossTriggerX : boss.x - 360;
      if (player.x + player.w * 0.5 >= triggerX) {
        boss.activated = true;
        game.level.bossGateLocked = true;
        boss.state = 'intro';
        boss.stateTimer = 0.95;
        boss.facing = player.x + player.w * 0.5 >= boss.x + boss.w * 0.5 ? 1 : -1;
        audioCall('playBossRoar');
        worldCall(game, 'triggerShake', 7, 0.45);
        worldCall(game, 'addShockwave', {
          x: boss.x + boss.w * 0.5,
          y: boss.y + boss.h * 0.5,
          maxRadius: 140,
          color: PALETTE.crimson,
          duration: 0.5,
        });
      }
    }

    if (!boss.activated) {
      boss.vy = Math.min(PHYSICS.MAX_FALL_SPEED, boss.vy + PHYSICS.GRAVITY * dt);
      moveVertical(boss, boss.vy * dt, game.level);
      return;
    }

    // Phase 2 ambient aura motes
    if (boss.phase2) {
      boss.auraTimer += dt;
      if (boss.auraTimer >= 0.08) {
        boss.auraTimer = 0;
        worldCall(
          game,
          'spawnParticles',
          boss.x + Math.random() * boss.w,
          boss.y + Math.random() * boss.h,
          {
            count: 1,
            color: [PALETTE.wraithViolet, PALETTE.crimson],
            speedMin: 20,
            speedMax: 75,
            sizeMin: 2,
            sizeMax: 4,
            lifeMin: 0.25,
            lifeMax: 0.5,
            gravity: -60,
          }
        );
      }
    }

    const pCenterX = player ? player.x + player.w * 0.5 : boss.x;
    const bCenterX = boss.x + boss.w * 0.5;
    const cadence = boss.phase2 ? 0.72 : 1.0;

    if (boss.state === 'intro') {
      boss.stateTimer -= dt;
      if (boss.stateTimer <= 0) {
        boss.state = 'idle';
        boss.stateTimer = 0.45;
      }
    } else if (boss.state === 'idle') {
      boss.facing = pCenterX >= bCenterX ? 1 : -1;
      const dist = Math.abs(pCenterX - bCenterX);
      if (dist > 150) {
        boss.vx += (boss.facing * (boss.phase2 ? 145 : 105) - boss.vx) * Math.min(1, dt * 6);
      } else {
        boss.vx *= Math.pow(0.05, dt);
      }

      boss.stateTimer -= dt;
      if (boss.stateTimer <= 0) {
        const next = chooseBossAttack(boss);
        if (next === 'dash') {
          boss.state = 'dash_windup';
          boss.stateTimer = 0.52 * cadence;
          boss.vx = 0;
        } else if (next === 'slam') {
          boss.state = 'slam_jump';
          boss.stateTimer = 0.14;
          boss.slamLanded = false;
          const jumpDist = Math.max(-280, Math.min(280, pCenterX - bCenterX));
          boss.vx = jumpDist * 1.35;
          boss.vy = boss.phase2 ? -720 : -670;
          boss.onGround = false;
        } else {
          boss.state = 'volley_windup';
          boss.stateTimer = 0.52 * cadence;
          boss.vx = 0;
        }
      }
    } else if (boss.state === 'dash_windup') {
      boss.facing = pCenterX >= bCenterX ? 1 : -1;
      boss.vx = 0;
      boss.stateTimer -= dt;
      if (Math.random() < 0.45) {
        worldCall(
          game,
          'spawnParticles',
          boss.x + boss.w * 0.5 - boss.facing * 20,
          boss.y + boss.h - 4,
          {
            count: 1,
            color: [PALETTE.crimson, PALETTE.amber],
            speedMin: 40,
            speedMax: 120,
            sizeMin: 2,
            sizeMax: 4,
            lifeMin: 0.18,
            lifeMax: 0.35,
            gravity: -30,
          }
        );
      }
      if (boss.stateTimer <= 0) {
        boss.state = 'dash';
        boss.stateTimer = 0.36;
        boss.vx = boss.facing * (boss.phase2 ? 730 : 610);
        worldCall(game, 'triggerShake', 4, 0.14);
        worldCall(game, 'addSlashArc', {
          x: boss.x + boss.w * 0.5 + boss.facing * 32,
          y: boss.y + boss.h * 0.5,
          dir: boss.facing > 0 ? 'right' : 'left',
          color: PALETTE.crimson,
          radius: 64,
          duration: 0.25,
        });
      }
    } else if (boss.state === 'dash') {
      boss.stateTimer -= dt;
      if (boss.afterimages.length === 0 || boss.stateTimer % 0.04 < dt) {
        boss.afterimages.push({
          x: boss.x,
          y: boss.y,
          facing: boss.facing,
          alpha: 0.65,
        });
      }
      if (boss.stateTimer <= 0) {
        boss.state = 'recover';
        boss.stateTimer = 0.44 * cadence;
        boss.vx = 0;
      }
    } else if (boss.state === 'slam_jump') {
      boss.stateTimer = Math.max(0, boss.stateTimer - dt);
      if (boss.onGround && boss.stateTimer <= 0 && !boss.slamLanded) {
        boss.slamLanded = true;
        boss.vx = 0;
        const slamY = boss.y + boss.h;
        const slamX = boss.x + boss.w * 0.5;
        worldCall(game, 'triggerShake', 8.5, 0.28);
        worldCall(game, 'addShockwave', {
          x: slamX,
          y: slamY - 8,
          maxRadius: 96,
          color: PALETTE.crimson,
          duration: 0.35,
        });
        worldCall(game, 'spawnParticles', slamX, slamY - 4, {
          count: 20,
          color: [PALETTE.bone, PALETTE.crimson, PALETTE.wraithViolet],
          speedMin: 110,
          speedMax: 340,
          sizeMin: 3,
          sizeMax: 6,
          lifeMin: 0.25,
          lifeMax: 0.55,
          gravity: 520,
        });
        audioCall('playLand');

        const waveSpeed = boss.phase2 ? 450 : 370;
        [-1, 1].forEach((dir) => {
          game.entities.projectiles.push({
            owner: 'boss',
            kind: 'shockwave',
            x: slamX + dir * 24,
            y: slamY - 18,
            vx: dir * waveSpeed,
            vy: 0,
            radius: 16,
            w: 22,
            h: 34,
            damage: 1,
            life: 2.2,
            gravity: 0,
            hitIds: new Set(),
          });
        });

        boss.state = 'recover';
        boss.stateTimer = 0.48 * cadence;
      }
    } else if (boss.state === 'volley_windup') {
      boss.facing = pCenterX >= bCenterX ? 1 : -1;
      boss.vx = 0;
      boss.stateTimer -= dt;
      if (boss.stateTimer <= 0) {
        const originX = boss.x + boss.w * 0.5 + boss.facing * 20;
        const originY = boss.y + 18;
        const targetX = pCenterX;
        const targetY = player ? player.y + player.h * 0.5 : originY + 20;
        const baseAngle = Math.atan2(targetY - originY, targetX - originX);
        const spreads = [-0.32, 0, 0.32];
        const orbSpeed = boss.phase2 ? 335 : 285;

        for (let i = 0; i < spreads.length; i++) {
          const ang = baseAngle + spreads[i];
          game.entities.projectiles.push({
            owner: 'boss',
            kind: 'wraith_orb',
            x: originX,
            y: originY,
            vx: Math.cos(ang) * orbSpeed,
            vy: Math.sin(ang) * orbSpeed - 55,
            radius: 10,
            damage: 1,
            life: 3.0,
            gravity: 165,
            hitIds: new Set(),
          });
        }
        worldCall(game, 'spawnParticles', originX, originY, {
          count: 14,
          color: [PALETTE.wraithViolet, PALETTE.crimson, '#ffffff'],
          speedMin: 60,
          speedMax: 180,
          sizeMin: 2,
          sizeMax: 5,
          lifeMin: 0.2,
          lifeMax: 0.4,
          gravity: 0,
        });
        audioCall('playCast');
        boss.state = 'recover';
        boss.stateTimer = 0.46 * cadence;
      }
    } else if (boss.state === 'recover') {
      boss.vx *= Math.pow(0.03, dt);
      boss.stateTimer -= dt;
      if (boss.stateTimer <= 0) {
        boss.state = 'idle';
        boss.stateTimer = boss.phase2 ? 0.34 : 0.62;
      }
    }

    // Apply gravity & collisions
    boss.vy = Math.min(PHYSICS.MAX_FALL_SPEED, boss.vy + PHYSICS.GRAVITY * dt);
    const hitWall = moveHorizontal(boss, boss.vx * dt, game.level);
    const hitArena = clampBossToArena(boss, game.level);
    if ((hitWall || hitArena) && boss.state === 'dash') {
      boss.vx = 0;
      boss.state = 'recover';
      boss.stateTimer = 0.36 * cadence;
      worldCall(game, 'triggerShake', 4, 0.14);
    }
    moveVertical(boss, boss.vy * dt, game.level);
  }

  function updateProjectiles(entities, dt, game) {
    const { level, player } = game;
    const { PALETTE } = getRefs();
    const list = entities.projectiles;

    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i];
      if (!p.hitIds) p.hitIds = new Set();

      p.life = (p.life != null ? p.life : 2.0) - dt;
      if (p.life <= 0) {
        list.splice(i, 1);
        continue;
      }

      if (p.gravity) {
        p.vy += p.gravity * dt;
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;

      // Trail particles
      if (p.kind === 'soul_bolt' && Math.random() < 0.7) {
        worldCall(game, 'spawnParticles', p.x, p.y, {
          count: 1,
          color: [PALETTE.soulCyan, '#b8fff3'],
          speedMin: 15,
          speedMax: 55,
          sizeMin: 2,
          sizeMax: 4,
          lifeMin: 0.12,
          lifeMax: 0.25,
          gravity: 0,
        });
      } else if ((p.kind === 'wisp_orb' || p.kind === 'wraith_orb') && Math.random() < 0.45) {
        worldCall(game, 'spawnParticles', p.x, p.y, {
          count: 1,
          color: [PALETTE.wraithViolet, PALETTE.crimson],
          speedMin: 10,
          speedMax: 45,
          sizeMin: 2,
          sizeMax: 3.5,
          lifeMin: 0.12,
          lifeMax: 0.28,
          gravity: 0,
        });
      }

      // Check solid wall collision
      if (level && level.tileSize) {
        const ts = level.tileSize;
        const col = Math.floor(p.x / ts);
        const row = Math.floor(p.y / ts);
        if (isSolidOrLockedGate(level, col, row)) {
          const burstCol =
            p.owner === 'player' ? PALETTE.soulCyan : PALETTE.wraithViolet;
          worldCall(game, 'spawnParticles', p.x, p.y, {
            count: 8,
            color: [burstCol, '#ffffff'],
            speedMin: 50,
            speedMax: 160,
            sizeMin: 2,
            sizeMax: 4,
            lifeMin: 0.15,
            lifeMax: 0.3,
            gravity: 100,
          });
          list.splice(i, 1);
          continue;
        }
      }

      const pr = p.radius || 10;
      const pBox = {
        x: p.x - (p.w ? p.w * 0.5 : pr),
        y: p.y - (p.h ? p.h * 0.5 : pr),
        w: p.w || pr * 2,
        h: p.h || pr * 2,
      };

      if (p.owner === 'player') {
        let consumed = false;

        // Urns
        for (let uIdx = 0; uIdx < entities.urns.length; uIdx++) {
          const urn = entities.urns[uIdx];
          if (!urn.broken && !p.hitIds.has(urn.id) && aabbOverlap(pBox, urn, 0, 0)) {
            p.hitIds.add(urn.id);
            urn.takeDamage(1, Math.sign(p.vx) * 100, 0, game);
          }
        }

        // Enemies (pierces regular enemies once each)
        for (let eIdx = 0; eIdx < entities.enemies.length; eIdx++) {
          const en = entities.enemies[eIdx];
          if (en.alive && !p.hitIds.has(en.id) && aabbOverlap(pBox, en, 0, 0)) {
            p.hitIds.add(en.id);
            const knockX = Math.sign(p.vx || 1) * 230;
            en.takeDamage(p.damage || 2, knockX, 0, game);
          }
        }

        // Boss (bursts on boss hit)
        for (const bTarget of [entities.boss, entities.boss2]) {
          if (bTarget && bTarget.alive && !bTarget.dying && (!p.hitIds || !p.hitIds.has(bTarget.id)) && aabbOverlap(pBox, bTarget, 0, 0)) {
            if (p.hitIds) p.hitIds.add(bTarget.id);
            if (typeof bTarget.takeDamage === 'function') {
              bTarget.takeDamage(p.damage || 2, Math.sign(p.vx || 1) * 140, 0, game);
            } else {
              bTarget.hp = Math.max(0, bTarget.hp - (p.damage || 2));
              bTarget.flashTimer = 0.14;
            }
            worldCall(game, 'addShockwave', {
              x: p.x,
              y: p.y,
              maxRadius: 38,
              color: PALETTE.soulCyan,
              duration: 0.25,
            });
            consumed = true;
            break;
          }
        }

        if (consumed) {
          list.splice(i, 1);
          continue;
        }
      } else {
        // Enemy / Boss projectile vs Player
        if (player && player.alive && aabbOverlap(pBox, player, 2, 3)) {
          const knockDir = p.vx !== 0 ? Math.sign(p.vx) : player.x < p.x ? -1 : 1;
          if (ReaperGame.Player && typeof ReaperGame.Player.damage === 'function') {
            ReaperGame.Player.damage(p.damage || 1, knockDir * 250, game);
          }
          if (p.kind !== 'shockwave') {
            worldCall(game, 'spawnParticles', p.x, p.y, {
              count: 8,
              color: [PALETTE.wraithViolet, PALETTE.crimson],
              speedMin: 40,
              speedMax: 160,
              sizeMin: 2,
              sizeMax: 4,
              lifeMin: 0.15,
              lifeMax: 0.3,
              gravity: 0,
            });
            list.splice(i, 1);
            continue;
          }
        }
      }
    }
  }

  function createBoss2(spawn, level) {
    const w = 58;
    const h = 72;
    const sx = spawn ? spawn.x : 282 * 40;
    const sy = spawn ? spawn.y - h - 60 : 20 * 40;
    return {
      type: 'seraph',
      id: 'boss2',
      name: 'VESPER, THE PALE SERAPH',
      isBoss: true,
      x: sx - w * 0.5,
      y: sy,
      w,
      h,
      vx: 0,
      vy: 0,
      facing: -1,
      hp: 320,
      maxHp: 320,
      alive: true,
      activated: false,
      dying: false,
      deathTimer: 0,
      state: 'dormant',
      stateTimer: 0,
      hoverTime: 0,
      dashDir: -1,
      flashTimer: 0,
      contactDamage: 1,
      soulReward: 50,
      takeDamage(amount) {
        if (!this.alive || this.dying) return;
        this.hp = Math.max(0, this.hp - amount);
        this.flashTimer = 0.14;
      },
    };
  }

  function updateBoss2(boss, dt, game, player) {
    if (!boss || !boss.alive) return;
    const { PALETTE, STATE } = ReaperGame;
    boss.flashTimer = Math.max(0, (boss.flashTimer || 0) - dt);
    boss.hoverTime = (boss.hoverTime || 0) + dt;

    if (boss.dying) {
      boss.deathTimer -= dt;
      if (boss.deathTimer <= 0) {
        boss.dying = false;
        boss.alive = false;
        if (typeof game.setState === 'function') {
          game.setState(STATE.VICTORY);
        } else {
          game.state = STATE.VICTORY;
        }
      }
      return;
    }

    if (boss.hp <= 0) {
      boss.dying = true;
      boss.deathTimer = 1.6;
      boss.vx = 0;
      boss.vy = 0;
      if (game.level) {
        game.level.boss2Defeated = true;
        game.level.boss2GateLocked = false;
      }
      if (ReaperGame.Audio && typeof ReaperGame.Audio.playBossRoar === 'function') {
        ReaperGame.Audio.playBossRoar();
      }
      return;
    }

    if (!boss.activated) {
      if (player && game.level && player.x >= game.level.boss2TriggerX) {
        boss.activated = true;
        boss.state = 'hover';
        boss.stateTimer = 1.6;
        game.level.boss2GateLocked = true;
        if (ReaperGame.Audio && typeof ReaperGame.Audio.playBossRoar === 'function') {
        ReaperGame.Audio.playBossRoar();
      }
      }
      return;
    }

    const bounds = (game.level && game.level.boss2ArenaBounds) || { minX: 248 * 40, maxX: 297 * 40 };
    const cx = boss.x + boss.w * 0.5;
    const cy = boss.y + boss.h * 0.5;
    const px = player ? player.x + player.w * 0.5 : cx - 200;
    const py = player ? player.y + player.h * 0.5 : cy;
    boss.facing = px >= cx ? 1 : -1;
    boss.stateTimer -= dt;

    if (boss.state === 'hover') {
      const targetY = 17 * 40 + Math.sin(boss.hoverTime * 2.4) * 36;
      boss.vy = (targetY - boss.y) * 3.2;
      boss.vx = Math.sign(px - cx) * 110;
      if (boss.stateTimer <= 0) {
        if (Math.random() < 0.5) {
          boss.state = 'dash';
          boss.stateTimer = 0.75;
          boss.dashDir = boss.facing;
          boss.vx = boss.dashDir * 440;
          boss.vy = Math.max(-180, Math.min(180, (py - cy) * 1.4));
        } else {
          boss.state = 'cast';
          boss.stateTimer = 0.9;
          boss.vx = 0;
          boss.vy = 0;
          // Fire 3 astral spears toward player
          const baseAngle = Math.atan2(py - cy, px - cx);
          for (const offset of [-0.26, 0, 0.26]) {
            const ang = baseAngle + offset;
            if (game.entities && Array.isArray(game.entities.projectiles)) {
              game.entities.projectiles.push({
                x: cx,
                y: cy,
                vx: Math.cos(ang) * 320,
                vy: Math.sin(ang) * 320,
                radius: 7,
                damage: 1,
                life: 2.8,
                color: PALETTE.wraithViolet,
                fromEnemy: true,
              });
            }
          }
        }
      }
    } else if (boss.state === 'dash' || boss.state === 'cast') {
      if (boss.stateTimer <= 0) {
        boss.state = 'hover';
        boss.stateTimer = boss.hp < boss.maxHp * 0.5 ? 1.15 : 1.55;
      }
    }

    boss.x = Math.max(bounds.minX + 20, Math.min(bounds.maxX - boss.w - 20, boss.x + boss.vx * dt));
    boss.y = Math.max(7 * 40, Math.min(23 * 40, boss.y + boss.vy * dt));
  }

  function renderBoss2(ctx, b, time) {
    if (!b || !b.alive) return;
    const PALETTE = ReaperGame.PALETTE;
    const cx = b.x + b.w * 0.5;
    const cy = b.y + b.h * 0.5;
    const wingFlap = Math.sin(time * 7) * 0.28;

    ctx.save();
    if (b.flashTimer > 0) {
      ctx.filter = 'brightness(2.2)';
    }

    // Seraph Wings
    ctx.fillStyle = PALETTE.wraithViolet;
    ctx.strokeStyle = PALETTE.soulCyan;
    ctx.lineWidth = 2;
    ctx.shadowColor = PALETTE.wraithViolet;
    ctx.shadowBlur = 16;
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(cx + side * 8, cy - 8);
      ctx.rotate(side * (-0.3 + wingFlap));
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(side * 42, -38, side * 66, -12);
      ctx.quadraticCurveTo(side * 40, 12, side * 14, 24);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Halo
    ctx.strokeStyle = PALETTE.soulCyan;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(cx, b.y - 6, 18, 6, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Robe / Body
    ctx.fillStyle = '#1d1633';
    ctx.beginPath();
    ctx.moveTo(cx, b.y + 8);
    ctx.lineTo(b.x + b.w, b.y + b.h);
    ctx.lineTo(b.x, b.y + b.h);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Glowing Eyes
    ctx.fillStyle = PALETTE.crimson;
    ctx.beginPath();
    ctx.arc(cx + b.facing * 8, b.y + 22, 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function createEntities(level) {
    const urnSpawns = (level && level.urns) || [];
    const enemySpawns = (level && level.enemySpawns) || [];
    const bossSpawn = level && level.bossSpawn;
    const boss2Spawn = level && level.boss2Spawn;

    return {
      urns: urnSpawns.map((s, idx) => createUrn(s, idx, level)),
      enemies: enemySpawns.map((s, idx) => createEnemy(s, idx, level)),
      boss: createBoss(bossSpawn, level),
      boss2: boss2Spawn ? createBoss2(boss2Spawn, level) : null,
      projectiles: [],
      stats: {
        enemiesKilled: 0,
        urnsBroken: 0,
      },
    };
  }

  function update(dt, game) {
    if (!game || !game.entities) return;
    const entities = game.entities;
    const player = game.player;

    updateUrns(entities, dt);

    for (let i = 0; i < entities.enemies.length; i++) {
      const e = entities.enemies[i];
      if (!e.alive) {
        if (!e.countedKill) {
          e.countedKill = true;
          entities.stats.enemiesKilled += 1;
        }
        continue;
      }

      e.animTime += dt;
      if (e.flashTimer > 0) e.flashTimer = Math.max(0, e.flashTimer - dt);
      if (e.shieldFlashTimer > 0) e.shieldFlashTimer = Math.max(0, e.shieldFlashTimer - dt);
      if (e.knockTimer > 0) e.knockTimer = Math.max(0, e.knockTimer - dt);

      if (e.type === 'crawler') {
        updateCrawler(e, dt, game, player);
      } else if (e.type === 'wisp') {
        updateWisp(e, dt, game, player);
      } else if (e.type === 'knight') {
        updateKnight(e, dt, game, player);
      }

      // Body-contact damage against player
      if (player && player.alive && aabbOverlap(e, player, 3, 4)) {
        const knockDir =
          player.x + player.w * 0.5 >= e.x + e.w * 0.5 ? 1 : -1;
        if (ReaperGame.Player && typeof ReaperGame.Player.damage === 'function') {
          ReaperGame.Player.damage(1, knockDir * 260, game);
        }
      }
    }

    if (entities.boss) {
      updateBoss(entities.boss, dt, game, player);
      const b = entities.boss;
      if (b.alive && !b.dying && player && player.alive && aabbOverlap(b, player, 6, 4)) {
        const knockDir =
          player.x + player.w * 0.5 >= b.x + b.w * 0.5 ? 1 : -1;
        if (ReaperGame.Player && typeof ReaperGame.Player.damage === 'function') {
          ReaperGame.Player.damage(1, knockDir * 310, game);
        }
      }
    }
    if (entities.boss2) {
      updateBoss2(entities.boss2, dt, game, player);
      const b2 = entities.boss2;
      if (b2.alive && !b2.dying && player && player.alive && aabbOverlap(b2, player, 6, 4)) {
        const knockDir =
          player.x + player.w * 0.5 >= b2.x + b2.w * 0.5 ? 1 : -1;
        if (ReaperGame.Player && typeof ReaperGame.Player.damage === 'function') {
          ReaperGame.Player.damage(1, knockDir * 310, game);
        }
      }
    }

    updateProjectiles(entities, dt, game);
  }

  function renderUrn(ctx, u, time) {
    if (u.broken) return;
    const { PALETTE } = getRefs();
    const cx = u.x + u.w * 0.5;
    const cy = u.y + u.h * 0.5;
    const pulse = 0.65 + 0.35 * Math.sin(time * 3 + u.glowPhase);

    ctx.save();

    // Soft cyan ambient glow
    const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, 24);
    grad.addColorStop(0, `rgba(78, 242, 210, ${0.26 * pulse})`);
    grad.addColorStop(1, 'rgba(78, 242, 210, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, 24, 0, Math.PI * 2);
    ctx.fill();

    // Urn silhouette
    ctx.fillStyle = '#12222d';
    ctx.strokeStyle = '#3c7a82';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx - 6, u.y + 4);
    ctx.lineTo(cx + 6, u.y + 4);
    ctx.lineTo(cx + 4, u.y + 8);
    ctx.quadraticCurveTo(u.x + u.w, u.y + 15, cx + 8, u.y + u.h - 2);
    ctx.lineTo(cx - 8, u.y + u.h - 2);
    ctx.quadraticCurveTo(u.x, u.y + 15, cx - 4, u.y + 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Ornate flared rim
    ctx.fillStyle = '#233b4a';
    ctx.fillRect(cx - 7, u.y + 1, 14, 4);

    // Glowing cyan soul band & rune
    ctx.fillStyle = PALETTE.soulCyan;
    ctx.globalAlpha = 0.72 * pulse;
    ctx.fillRect(cx - 8, u.y + 14, 16, 3);
    ctx.beginPath();
    ctx.arc(cx, u.y + 20, 2.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function renderCrawler(ctx, e, time) {
    const { PALETTE } = getRefs();
    const cx = e.x + e.w * 0.5;
    const cy = e.y + e.h * 0.5;
    const hitFlash = e.flashTimer > 0;
    const telegraph = e.state === 'telegraph';

    ctx.save();
    ctx.translate(cx, e.y + e.h);
    ctx.scale(e.facing, 1);

    // Animated scuttle legs
    const legSwing = Math.sin(e.animTime * (e.state === 'lunge' ? 24 : 11)) * 3;
    ctx.strokeStyle = hitFlash ? '#ffffff' : PALETTE.boneShadow;
    ctx.lineWidth = 2;
    for (let i = -1; i <= 1; i++) {
      const lx = i * 9;
      ctx.beginPath();
      ctx.moveTo(lx, -5);
      ctx.lineTo(lx + (i % 2 === 0 ? legSwing : -legSwing), 0);
      ctx.stroke();
    }

    // Armored beetle shell
    ctx.fillStyle = hitFlash ? '#ffffff' : '#181c2b';
    ctx.strokeStyle = hitFlash ? '#ffffff' : PALETTE.bone;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-16, -4);
    ctx.quadraticCurveTo(-15, -22, 2, -23);
    ctx.quadraticCurveTo(16, -21, 16, -5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Segmented bone plates
    if (!hitFlash) {
      ctx.fillStyle = PALETTE.bone;
      ctx.beginPath();
      ctx.moveTo(-12, -10);
      ctx.quadraticCurveTo(-6, -21, 4, -21);
      ctx.lineTo(1, -10);
      ctx.closePath();
      ctx.fill();

      // Mandible horn
      ctx.strokeStyle = PALETTE.bone;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(12, -8);
      ctx.lineTo(19, -12);
      ctx.stroke();
    }

    // Glowing eye
    ctx.fillStyle = telegraph ? PALETTE.amber : PALETTE.soulCyan;
    ctx.shadowColor = telegraph ? PALETTE.amber : PALETTE.soulCyan;
    ctx.shadowBlur = telegraph ? 10 : 6;
    ctx.beginPath();
    ctx.arc(9, -11, telegraph ? 3.2 : 2.3, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function renderWisp(ctx, e, time) {
    const { PALETTE } = getRefs();
    const cx = e.x + e.w * 0.5;
    const cy = e.y + e.h * 0.5 + Math.sin(e.bobPhase) * 3;
    const hitFlash = e.flashTimer > 0;
    const charging = e.state === 'charge';

    ctx.save();

    // Violet spectral aura
    const auraRadius = charging ? 32 + Math.sin(time * 30) * 5 : 24;
    const grad = ctx.createRadialGradient(cx, cy, 3, cx, cy, auraRadius);
    grad.addColorStop(0, charging ? 'rgba(195, 130, 255, 0.7)' : 'rgba(158, 107, 255, 0.38)');
    grad.addColorStop(1, 'rgba(158, 107, 255, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, auraRadius, 0, Math.PI * 2);
    ctx.fill();

    // Trailing flame wisps below
    ctx.fillStyle = hitFlash ? '#ffffff' : 'rgba(158, 107, 255, 0.65)';
    for (let i = -1; i <= 1; i++) {
      const sway = Math.sin(time * 7 + i * 1.4) * 3;
      ctx.beginPath();
      ctx.moveTo(cx + i * 5 - 3, cy + 10);
      ctx.lineTo(cx + i * 5 + sway, cy + 21 + (i === 0 ? 4 : 0));
      ctx.lineTo(cx + i * 5 + 3, cy + 10);
      ctx.closePath();
      ctx.fill();
    }

    // Lantern iron frame
    ctx.strokeStyle = hitFlash ? '#ffffff' : '#4a5575';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - 11, cy - 11);
    ctx.lineTo(cx, cy - 17);
    ctx.lineTo(cx + 11, cy - 11);
    ctx.lineTo(cx + 11, cy + 11);
    ctx.lineTo(cx - 11, cy + 11);
    ctx.closePath();
    ctx.stroke();

    // Floating skull core inside lantern
    ctx.fillStyle = hitFlash ? '#ffffff' : PALETTE.bone;
    ctx.beginPath();
    ctx.arc(cx, cy - 1, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(cx - 4, cy + 4, 8, 5);

    // Eyes
    ctx.fillStyle = charging ? '#ffffff' : PALETTE.wraithViolet;
    ctx.shadowColor = PALETTE.wraithViolet;
    ctx.shadowBlur = charging ? 12 : 6;
    const eyeShift = e.facing * 2;
    ctx.beginPath();
    ctx.arc(cx - 2.5 + eyeShift, cy - 1, 2, 0, Math.PI * 2);
    ctx.arc(cx + 2.5 + eyeShift, cy - 1, 2, 0, Math.PI * 2);
    ctx.fill();

    if (charging) {
      const prog = Math.max(0, 1 - e.stateTimer / 0.56);
      ctx.strokeStyle = '#e4ccff';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(cx, cy, 18 - prog * 8, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }

  function renderKnight(ctx, e, time) {
    const { PALETTE } = getRefs();
    const cx = e.x + e.w * 0.5;
    const hitFlash = e.flashTimer > 0;
    const windup = e.state === 'windup';
    const cleave = e.state === 'cleave';
    const walkBob = Math.abs(e.vx) > 10 ? Math.abs(Math.sin(e.animTime * 9)) * 2.5 : 0;

    ctx.save();
    ctx.translate(cx, e.y + e.h - walkBob);
    ctx.scale(e.facing, 1);

    // Tattered dark cloak/skirt
    ctx.fillStyle = hitFlash ? '#ffffff' : '#121522';
    ctx.strokeStyle = hitFlash ? '#ffffff' : '#3a4668';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-12, -38);
    ctx.lineTo(11, -38);
    ctx.lineTo(14, -2);
    ctx.lineTo(5, -6);
    ctx.lineTo(-2, 0);
    ctx.lineTo(-10, -5);
    ctx.lineTo(-15, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Ribbed torso armor
    ctx.fillStyle = hitFlash ? '#ffffff' : '#252c40';
    ctx.fillRect(-10, -40, 20, 22);
    if (!hitFlash) {
      ctx.strokeStyle = PALETTE.boneShadow;
      ctx.lineWidth = 1.4;
      for (let r = 0; r < 3; r++) {
        ctx.beginPath();
        ctx.moveTo(-7, -34 + r * 5);
        ctx.lineTo(7, -34 + r * 5);
        ctx.stroke();
      }
    }

    // Horned skull helm
    ctx.fillStyle = hitFlash ? '#ffffff' : PALETTE.bone;
    ctx.beginPath();
    ctx.arc(0, -46, 9, 0, Math.PI * 2);
    ctx.fill();
    // Horns
    ctx.strokeStyle = hitFlash ? '#ffffff' : PALETTE.boneShadow;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-6, -51);
    ctx.quadraticCurveTo(-13, -61, -7, -64);
    ctx.moveTo(4, -52);
    ctx.quadraticCurveTo(10, -60, 6, -63);
    ctx.stroke();

    // Crimson eye glow
    ctx.fillStyle = windup ? '#ff7b89' : PALETTE.crimson;
    ctx.shadowColor = PALETTE.crimson;
    ctx.shadowBlur = windup ? 12 : 6;
    ctx.beginPath();
    ctx.arc(4, -46, windup ? 3 : 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Heavy Bone Cleaver (behind/raised during windup, forward during cleave)
    ctx.save();
    const bladeAngle = windup ? -2.2 : cleave ? 0.85 : -0.55;
    ctx.translate(-3, -34);
    ctx.rotate(bladeAngle);
    ctx.fillStyle = hitFlash ? '#ffffff' : '#cbd4e6';
    ctx.strokeStyle = windup ? PALETTE.crimson : '#526080';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -2);
    ctx.lineTo(28, -4);
    ctx.lineTo(34, 4);
    ctx.lineTo(0, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Front Bone Shield (prominent silhouette!)
    const shieldPulse = e.shieldFlashTimer > 0;
    ctx.fillStyle = shieldPulse ? '#ffe599' : hitFlash ? '#ffffff' : PALETTE.bone;
    ctx.strokeStyle = shieldPulse ? PALETTE.amber : '#46506b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(10, -42);
    ctx.lineTo(20, -38);
    ctx.lineTo(20, -13);
    ctx.lineTo(13, -4);
    ctx.lineTo(8, -12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Shield crest slit
    if (!shieldPulse && !hitFlash) {
      ctx.strokeStyle = '#3c455c';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(14, -34);
      ctx.lineTo(14, -13);
      ctx.stroke();
    }

    ctx.restore();
  }

  function renderBossSprite(ctx, b, alphaOverride, time) {
    const { PALETTE } = getRefs();
    const cx = b.x + b.w * 0.5;
    const hitFlash = b.flashTimer > 0 && alphaOverride == null;
    const isDashWindup = b.state === 'dash_windup';
    const isVolleyWindup = b.state === 'volley_windup';
    const isSlam = b.state === 'slam_jump';
    const crouchY = isDashWindup ? 10 : 0;

    ctx.save();
    if (alphaOverride != null) ctx.globalAlpha = alphaOverride;
    ctx.translate(cx, b.y + b.h + crouchY * 0.35);
    ctx.scale(b.facing, 1);

    // Phase 2 violet/crimson aura
    if (b.phase2 && alphaOverride == null && !b.dying) {
      const aura = ctx.createRadialGradient(0, -45, 8, 0, -45, 68);
      aura.addColorStop(0, 'rgba(158, 107, 255, 0.36)');
      aura.addColorStop(1, 'rgba(232, 74, 95, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, -45, 68, 0, Math.PI * 2);
      ctx.fill();
    }

    // Tattered crimson/violet royal mantle
    ctx.fillStyle = hitFlash ? '#ffffff' : b.phase2 ? '#1f1233' : '#24101c';
    ctx.strokeStyle = hitFlash ? '#ffffff' : b.phase2 ? PALETTE.wraithViolet : PALETTE.crimson;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-24, -66 + crouchY);
    ctx.lineTo(22, -66 + crouchY);
    ctx.lineTo(29, -4);
    ctx.lineTo(14, -11);
    ctx.lineTo(3, 0);
    ctx.lineTo(-9, -10);
    ctx.lineTo(-22, 0);
    ctx.lineTo(-30, -8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Heavy pauldrons & ribcage armor
    ctx.fillStyle = hitFlash ? '#ffffff' : '#2b243d';
    ctx.fillRect(-20, -64 + crouchY, 40, 32);
    ctx.fillStyle = hitFlash ? '#ffffff' : PALETTE.boneShadow;
    ctx.beginPath();
    ctx.ellipse(-20, -60 + crouchY, 12, 8, -0.25, 0, Math.PI * 2);
    ctx.ellipse(20, -60 + crouchY, 12, 8, 0.25, 0, Math.PI * 2);
    ctx.fill();

    // Crowned Colossus Skull
    ctx.fillStyle = hitFlash ? '#ffffff' : PALETTE.bone;
    ctx.beginPath();
    ctx.arc(2, -74 + crouchY, 14, 0, Math.PI * 2);
    ctx.fill();

    // Tall jagged crown horns
    ctx.strokeStyle = hitFlash ? '#ffffff' : PALETTE.bone;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(-8, -82 + crouchY);
    ctx.lineTo(-16, -101 + crouchY);
    ctx.moveTo(2, -86 + crouchY);
    ctx.lineTo(2, -103 + crouchY);
    ctx.moveTo(10, -82 + crouchY);
    ctx.lineTo(18, -99 + crouchY);
    ctx.stroke();

    // Glowing Warden eyes
    const eyeCol = b.phase2 ? PALETTE.wraithViolet : PALETTE.crimson;
    ctx.fillStyle = isDashWindup || isVolleyWindup ? '#ffffff' : eyeCol;
    ctx.shadowColor = eyeCol;
    ctx.shadowBlur = isDashWindup ? 16 : 9;
    ctx.beginPath();
    ctx.ellipse(7, -74 + crouchY, 4.5, 2.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Halberd
    ctx.save();
    let halberdAngle = -0.35;
    if (isDashWindup) halberdAngle = -2.4;
    else if (b.state === 'dash') halberdAngle = 0.25;
    else if (isVolleyWindup || isSlam) halberdAngle = -1.55;

    ctx.translate(6, -50 + crouchY);
    ctx.rotate(halberdAngle);
    ctx.strokeStyle = hitFlash ? '#ffffff' : '#6d7899';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(-18, 0);
    ctx.lineTo(54, 0);
    ctx.stroke();

    // Halberd crescent blade
    ctx.fillStyle = hitFlash ? '#ffffff' : '#d9e3f7';
    ctx.strokeStyle = isDashWindup || isVolleyWindup ? eyeCol : '#7585ad';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(36, -2);
    ctx.lineTo(62, 0);
    ctx.lineTo(42, 16);
    ctx.quadraticCurveTo(34, 8, 36, -2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (isVolleyWindup) {
      const sigilR = 14 + Math.sin(time * 24) * 3;
      ctx.strokeStyle = PALETTE.wraithViolet;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(54, 0, sigilR, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    ctx.restore();
  }

  function renderBoss(ctx, b, time) {
    if (!b || (!b.alive && !b.dying)) return;
    const { PALETTE } = getRefs();

    // Afterimages
    for (let i = 0; i < b.afterimages.length; i++) {
      const img = b.afterimages[i];
      renderBossSprite(
        ctx,
        { ...b, x: img.x, y: img.y, facing: img.facing, flashTimer: 0 },
        img.alpha * 0.45,
        time
      );
    }

    // Telegraph dash laser guide
    if (b.state === 'dash_windup') {
      ctx.save();
      const sy = b.y + b.h * 0.55;
      const sx = b.x + b.w * 0.5;
      const grad = ctx.createLinearGradient(sx, sy, sx + b.facing * 360, sy);
      grad.addColorStop(0, 'rgba(232, 74, 95, 0.55)');
      grad.addColorStop(1, 'rgba(232, 74, 95, 0)');
      ctx.strokeStyle = grad;
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + b.facing * 360, sy);
      ctx.stroke();
      ctx.restore();
    }

    if (b.dying) {
      const fade = Math.max(0, b.deathTimer / 1.4);
      renderBossSprite(ctx, b, fade, time);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = PALETTE.soulCyan;
      ctx.globalAlpha = 0.4 * (1 - fade);
      ctx.beginPath();
      ctx.arc(b.x + b.w * 0.5, b.y + b.h * 0.45, (1 - fade) * 70, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else {
      renderBossSprite(ctx, b, null, time);
    }
  }

  function renderProjectiles(ctx, projectiles, time) {
    const { PALETTE } = getRefs();
    for (let i = 0; i < projectiles.length; i++) {
      const p = projectiles[i];
      ctx.save();

      if (p.kind === 'soul_bolt') {
        const dir = p.vx >= 0 ? 1 : -1;
        ctx.translate(p.x, p.y);
        ctx.scale(dir, 1);

        // Glowing cyan soul crescent
        const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, 22);
        grad.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
        grad.addColorStop(0.45, 'rgba(78, 242, 210, 0.75)');
        grad.addColorStop(1, 'rgba(78, 242, 210, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, 22, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#e8fffb';
        ctx.beginPath();
        ctx.moveTo(14, 0);
        ctx.quadraticCurveTo(2, -12, -12, -10);
        ctx.quadraticCurveTo(-2, 0, -12, 10);
        ctx.quadraticCurveTo(2, 12, 14, 0);
        ctx.closePath();
        ctx.fill();
      } else if (p.kind === 'shockwave') {
        const dir = p.vx >= 0 ? 1 : -1;
        ctx.translate(p.x, p.y);
        ctx.scale(dir, 1);

        ctx.fillStyle = 'rgba(232, 74, 95, 0.85)';
        ctx.shadowColor = PALETTE.crimson;
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.moveTo(-12, 16);
        ctx.quadraticCurveTo(-2, -16, 12, -18);
        ctx.quadraticCurveTo(6, 2, 11, 16);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#ffd1dc';
        ctx.beginPath();
        ctx.moveTo(-5, 16);
        ctx.quadraticCurveTo(2, -8, 9, -12);
        ctx.lineTo(7, 16);
        ctx.closePath();
        ctx.fill();
      } else {
        // Wisp orb / Wraith orb
        const r = p.radius || 9;
        const pulse = 1 + 0.14 * Math.sin(time * 16 + i);
        const grad = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, r * 2.2 * pulse);
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.35, PALETTE.wraithViolet);
        grad.addColorStop(0.75, 'rgba(232, 74, 95, 0.45)');
        grad.addColorStop(1, 'rgba(158, 107, 255, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r * 2.2 * pulse, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#f5ebff';
        ctx.beginPath();
        ctx.arc(p.x, p.y, r * 0.55, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }
  }

  function renderEnemyHealthBar(ctx, e) {
    if (!e.alive || e.hp >= e.maxHp) return;
    const barW = Math.max(26, e.w);
    const barH = 4;
    const x = e.x + (e.w - barW) * 0.5;
    const y = e.y - 10;

    ctx.save();
    ctx.fillStyle = 'rgba(6, 8, 14, 0.8)';
    ctx.fillRect(x - 1, y - 1, barW + 2, barH + 2);
    ctx.fillStyle = e.type === 'wisp' ? ReaperGame.PALETTE.wraithViolet : ReaperGame.PALETTE.crimson;
    ctx.fillRect(x, y, barW * Math.max(0, e.hp / e.maxHp), barH);
    ctx.restore();
  }

  function render(ctx, camera, time, gameEntities) {
    const entities = gameEntities || (ReaperGame.currentGame && ReaperGame.currentGame.entities);
    if (!entities) return;

    const camX = (camera && camera.x) || 0;
    const camY = (camera && camera.y) || 0;
    const shakeX = (camera && camera.shakeX) || 0;
    const shakeY = (camera && camera.shakeY) || 0;
    const camW = (camera && camera.width) || ReaperGame.CONFIG.WIDTH;
    const camH = (camera && camera.height) || ReaperGame.CONFIG.HEIGHT;
    const t = time || 0;

    ctx.save();
    ctx.translate(-(camX + shakeX), -(camY + shakeY));

    for (let i = 0; i < entities.urns.length; i++) {
      const u = entities.urns[i];
      if (u.broken) continue;
      if (u.x + u.w < camX - 80 || u.x > camX + camW + 80) continue;
      renderUrn(ctx, u, t);
    }

    for (let i = 0; i < entities.enemies.length; i++) {
      const e = entities.enemies[i];
      if (!e.alive) continue;
      if (e.x + e.w < camX - 100 || e.x > camX + camW + 100) continue;
      if (e.y + e.h < camY - 100 || e.y > camY + camH + 100) continue;

      if (e.type === 'crawler') renderCrawler(ctx, e, t);
      else if (e.type === 'wisp') renderWisp(ctx, e, t);
      else if (e.type === 'knight') renderKnight(ctx, e, t);
      renderEnemyHealthBar(ctx, e);
    }

    if (entities.boss) {
      renderBoss(ctx, entities.boss, t);
    }
    if (entities.boss2) {
      renderBoss2(ctx, entities.boss2, t);
    }

    renderProjectiles(ctx, entities.projectiles, t);
    ctx.restore();
  }

  ReaperGame.Enemies = {
    createEntities,
    createBoss2,
    update,
    render,
  };
})(window);
