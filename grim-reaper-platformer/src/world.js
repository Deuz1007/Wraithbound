(function (global) {
  'use strict';

  const ReaperGame = (global.ReaperGame = global.ReaperGame || {});
  const { CONFIG, TILES, PALETTE } = ReaperGame;

  const MAX_PARTICLES = 260;
  const AMBIENT_MOTE_COUNT = 75;

  function hash2D(c, r) {
    let n = (c * 374761393 + r * 668265263) ^ 0x5bf03635;
    n = (n ^ (n >> 13)) * 1274126177;
    return ((n ^ (n >> 16)) >>> 0) / 4294967295;
  }

  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function hexToRgba(hex, alpha) {
    if (!hex || hex[0] !== '#') return `rgba(78, 242, 210, ${alpha})`;
    let h = hex.slice(1);
    if (h.length === 3) {
      h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    }
    const r = parseInt(h.slice(0, 2), 16) || 0;
    const g = parseInt(h.slice(2, 4), 16) || 0;
    const b = parseInt(h.slice(4, 6), 16) || 0;
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  function createWorld(level) {
    const viewW = CONFIG.WIDTH || 1280;
    const viewH = CONFIG.HEIGHT || 720;

    const startCamX = clamp(
      level.playerSpawn.x - viewW * 0.4,
      0,
      Math.max(0, level.width - viewW)
    );
    const startCamY = clamp(
      level.playerSpawn.y - viewH * 0.56,
      0,
      Math.max(0, level.height - viewH)
    );

    const camera = {
      x: startCamX,
      y: startCamY,
      width: viewW,
      height: viewH,
      shakeX: 0,
      shakeY: 0,
    };

    // Pooled particle ring buffer
    const particles = [];
    for (let i = 0; i < MAX_PARTICLES; i++) {
      particles.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        size: 3,
        color: PALETTE.soulCyan,
        life: 0,
        maxLife: 1,
        gravity: 0,
        drag: 0.96,
        glow: false,
        shape: 'circle',
      });
    }
    let particleCursor = 0;

    const slashArcs = [];
    const shockwaves = [];

    // Ambient floating soul embers / crypt ash
    const ambientMotes = [];
    for (let i = 0; i < AMBIENT_MOTE_COUNT; i++) {
      const isCyan = i % 3 !== 0;
      ambientMotes.push({
        x: Math.random() * level.width,
        y: Math.random() * level.height,
        vx: (Math.random() - 0.5) * 14,
        vy: -8 - Math.random() * 18,
        size: 1.2 + Math.random() * 2.4,
        phase: Math.random() * Math.PI * 2,
        speed: 0.7 + Math.random() * 1.4,
        alpha: 0.25 + Math.random() * 0.55,
        color: isCyan ? PALETTE.soulCyan : i % 6 === 0 ? PALETTE.wraithViolet : PALETTE.bone,
      });
    }

    // Pre-generate deterministic parallax gothic architecture
    const farCathedrals = [];
    for (let x = -120; x < 3400; x += 220) {
      const h = 210 + ((Math.abs(x * 17) % 5) * 42);
      const w = 130 + ((Math.abs(x * 31) % 3) * 35);
      farCathedrals.push({
        x,
        w,
        h,
        hasSpire: ((Math.abs(x) / 220) | 0) % 2 === 0,
        hasWindow: ((Math.abs(x) / 220) | 0) % 3 !== 1,
      });
    }

    const midPillars = [];
    for (let x = -80; x < 4200; x += 190) {
      const idx = Math.abs((x / 190) | 0);
      midPillars.push({
        x,
        w: 44 + (idx % 3) * 14,
        brokenTop: idx % 4 === 1,
        hasChains: idx % 2 === 0,
        chainDrop: 90 + (idx % 4) * 38,
        stalactiteLen: 50 + (idx % 5) * 26,
      });
    }

    const nearVaults = [];
    for (let x = -60; x < 5000; x += 280) {
      const idx = Math.abs((x / 280) | 0);
      nearVaults.push({
        x,
        archW: 160 + (idx % 2) * 40,
        archH: 220 + (idx % 3) * 30,
        hasAlcove: idx % 2 === 1,
      });
    }

    const world = {
      level,
      camera,
      hitstopTimer: 0,
      shakeIntensity: 0,
      shakeDuration: 0,
      shakeTimer: 0,
      lookaheadX: 70,
      particles,
      slashArcs,
      shockwaves,
      ambientMotes,

      isHitstopped() {
        return this.hitstopTimer > 0;
      },

      triggerHitstop(duration) {
        if (duration > 0) {
          this.hitstopTimer = Math.max(this.hitstopTimer, duration);
        }
      },

      triggerShake(intensity, duration) {
        const dur = duration || 0.2;
        if (intensity >= this.shakeIntensity || this.shakeTimer <= 0) {
          this.shakeIntensity = intensity;
          this.shakeDuration = dur;
          this.shakeTimer = dur;
        } else {
          this.shakeTimer = Math.max(this.shakeTimer, dur);
        }
      },

      spawnParticles(x, y, opts = {}) {
        const count = opts.count || 8;
        const color = opts.color || PALETTE.soulCyan;
        const speedMin = opts.speedMin !== undefined ? opts.speedMin : (opts.speed !== undefined ? opts.speed * 0.5 : 40);
        const speedMax = opts.speedMax !== undefined ? opts.speedMax : (opts.speed !== undefined ? opts.speed : 180);
        const baseAngle = opts.angle !== undefined ? opts.angle : 0;
        const spread = opts.spread !== undefined ? opts.spread : Math.PI * 2;
        const angleMin = opts.angleMin !== undefined ? opts.angleMin : baseAngle - spread * 0.5;
        const angleMax = opts.angleMax !== undefined ? opts.angleMax : baseAngle + spread * 0.5;
        const sizeMin = opts.sizeMin !== undefined ? opts.sizeMin : (opts.size !== undefined ? opts.size * 0.7 : 2);
        const sizeMax = opts.sizeMax !== undefined ? opts.sizeMax : (opts.size !== undefined ? opts.size : 5);
        const lifeMin = opts.lifeMin !== undefined ? opts.lifeMin : (opts.life !== undefined ? opts.life * 0.7 : 0.25);
        const lifeMax = opts.lifeMax !== undefined ? opts.lifeMax : (opts.life !== undefined ? opts.life : 0.55);
        const gravity = opts.gravity !== undefined ? opts.gravity : 240;
        const drag = opts.drag !== undefined ? opts.drag : 0.95;
        const glow = opts.glow !== undefined ? opts.glow : true;
        const shape = opts.shape || 'circle';
        const biasVx = opts.vx || 0;
        const biasVy = opts.vy || 0;

        for (let i = 0; i < count; i++) {
          const p = particles[particleCursor];
          particleCursor = (particleCursor + 1) % MAX_PARTICLES;

          const ang = lerp(angleMin, angleMax, Math.random());
          const spd = lerp(speedMin, speedMax, Math.random());
          p.active = true;
          p.x = x + (Math.random() - 0.5) * (opts.jitter || 6);
          p.y = y + (Math.random() - 0.5) * (opts.jitter || 6);
          p.vx = Math.cos(ang) * spd + biasVx;
          p.vy = Math.sin(ang) * spd + biasVy;
          p.size = lerp(sizeMin, sizeMax, Math.random());
          p.color = Array.isArray(color)
            ? color[(Math.random() * color.length) | 0]
            : color;
          p.maxLife = lerp(lifeMin, lifeMax, Math.random());
          p.life = p.maxLife;
          p.gravity = gravity;
          p.drag = drag;
          p.glow = glow;
          p.shape = shape;
        }
      },

      addSlashArc(arg1, y, dir, radius, color, duration) {
        const opts =
          typeof arg1 === 'object' && arg1 !== null
            ? arg1
            : { x: arg1, y, dir, radius, color, duration };

        let angle = 0;
        if (typeof opts.dir === 'number') {
          angle = opts.dir;
        } else if (opts.dir === 'left') {
          angle = Math.PI;
        } else if (opts.dir === 'up') {
          angle = -Math.PI * 0.5;
        } else if (opts.dir === 'down') {
          angle = Math.PI * 0.5;
        }

        const dur = opts.duration || 0.16;
        slashArcs.push({
          x: opts.x || 0,
          y: opts.y || 0,
          angle,
          radius: opts.radius || 58,
          color: opts.color || PALETTE.scytheGlow,
          coreColor: opts.coreColor || PALETTE.scytheBlade,
          life: dur,
          maxLife: dur,
          flip: opts.flip !== undefined ? opts.flip : (opts.dir === 'left' ? -1 : 1),
        });
      },

      addShockwave(arg1, y, maxRadius, color, duration, lineWidth) {
        const opts =
          typeof arg1 === 'object' && arg1 !== null
            ? arg1
            : { x: arg1, y, maxRadius, color, duration, lineWidth };

        const dur = opts.duration || 0.35;
        shockwaves.push({
          x: opts.x || 0,
          y: opts.y || 0,
          radius: opts.startRadius || 10,
          maxRadius: opts.maxRadius || 120,
          color: opts.color || PALETTE.soulCyan,
          lineWidth: opts.lineWidth || 4,
          life: dur,
          maxLife: dur,
        });
      },

      update(dt, game) {
        const lvl = (game && game.level) || level;
        const player = game && game.player;

        if (this.hitstopTimer > 0) {
          this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
        }

        // Screen shake decay
        if (this.shakeTimer > 0) {
          this.shakeTimer = Math.max(0, this.shakeTimer - dt);
          const norm = this.shakeDuration > 0 ? this.shakeTimer / this.shakeDuration : 0;
          const mag = this.shakeIntensity * norm;
          camera.shakeX = (Math.random() * 2 - 1) * mag;
          camera.shakeY = (Math.random() * 2 - 1) * mag;
          if (this.shakeTimer <= 0) {
            this.shakeIntensity = 0;
            camera.shakeX = 0;
            camera.shakeY = 0;
          }
        } else {
          camera.shakeX = 0;
          camera.shakeY = 0;
        }

        // Update pooled particles
        const dragFactor60 = dt * 60;
        for (let i = 0; i < MAX_PARTICLES; i++) {
          const p = particles[i];
          if (!p.active) continue;
          p.life -= dt;
          if (p.life <= 0) {
            p.active = false;
            continue;
          }
          const d = Math.pow(p.drag, dragFactor60);
          p.vx *= d;
          p.vy = p.vy * d + p.gravity * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
        }

        // Update slash arcs
        for (let i = slashArcs.length - 1; i >= 0; i--) {
          slashArcs[i].life -= dt;
          if (slashArcs[i].life <= 0) {
            slashArcs.splice(i, 1);
          }
        }

        // Update shockwaves
        for (let i = shockwaves.length - 1; i >= 0; i--) {
          shockwaves[i].life -= dt;
          if (shockwaves[i].life <= 0) {
            shockwaves.splice(i, 1);
          }
        }

        // Update ambient floating soul motes
        for (let i = 0; i < ambientMotes.length; i++) {
          const m = ambientMotes[i];
          m.phase += dt * m.speed;
          m.x += (m.vx + Math.sin(m.phase) * 10) * dt;
          m.y += m.vy * dt;
          if (m.y < -10) {
            m.y = lvl.height + 10;
            m.x = Math.random() * lvl.width;
          }
          if (m.x < 0) m.x += lvl.width;
          if (m.x > lvl.width) m.x -= lvl.width;
        }

        // Update swaying hanging lanterns (subtle crypt breeze + player dash/pass disturbance)
        if (lvl && lvl.lanterns) {
          const px = player ? player.x + (player.w || 26) * 0.5 : -9999;
          const py = player ? player.y + (player.h || 46) * 0.5 : -9999;
          const pvx = player ? player.vx || 0 : 0;
          const tNow = (game && game.time) || 0;

          for (let i = 0; i < lvl.lanterns.length; i++) {
            const lan = lvl.lanterns[i];
            const breeze = Math.sin(tNow * 1.3 + i * 1.7) * 0.14;
            const spring = -9.5 * lan.angle + breeze;
            lan.angVel = (lan.angVel + spring * dt) * Math.pow(0.92, dragFactor60);

            if (player && Math.abs(pvx) > 80) {
              const tipX = lan.x + Math.sin(lan.angle) * lan.chainLen;
              const tipY = lan.y + Math.cos(lan.angle) * lan.chainLen;
              const dx = px - tipX;
              const dy = py - tipY;
              if (dx * dx + dy * dy < 68 * 68) {
                lan.angVel += clamp(pvx * 0.0025, -1.2, 1.2) * dt * 25;
              }
            }

            lan.angle = clamp(lan.angle + lan.angVel * dt, -0.55, 0.55);
          }
        }

        // Keep external game.camera object synced if separate reference exists
        if (game && game.camera && game.camera !== camera) {
          game.camera.x = camera.x;
          game.camera.y = camera.y;
          game.camera.width = camera.width;
          game.camera.height = camera.height;
          game.camera.shakeX = camera.shakeX;
          game.camera.shakeY = camera.shakeY;
        }
      },

      updateCamera(dt, player, lvl) {
        const activeLevel = lvl || level;
        if (!player) return;

        const facing = player.facing || 1;
        const lookAlpha = 1 - Math.exp(-5.5 * dt);
        this.lookaheadX = lerp(this.lookaheadX, facing * 90, lookAlpha);

        const targetCenterX = player.x + (player.w || 26) * 0.5 + this.lookaheadX;
        const targetCenterY = player.y + (player.h || 46) * 0.5;

        let targetX = targetCenterX - camera.width * 0.5;
        let targetY = targetCenterY - camera.height * 0.54;

        let minX = 0;
        let maxX = Math.max(0, activeLevel.width - camera.width);
        let minY = 0;
        let maxY = Math.max(0, activeLevel.height - camera.height);

        if (activeLevel.bossGateLocked && !activeLevel.bossDefeated && activeLevel.bossArenaBounds) {
          minX = activeLevel.bossArenaBounds.minX;
          maxX = Math.max(minX, activeLevel.bossArenaBounds.maxX - camera.width);
          // Frame the grand vaulted boss sanctum cleanly
          minY = Math.max(0, 5 * activeLevel.tileSize);
          maxY = Math.min(maxY, 30 * activeLevel.tileSize - camera.height);
        }

        targetX = clamp(targetX, minX, maxX);
        targetY = clamp(targetY, minY, maxY);

        const dampX = 1 - Math.exp(-8.5 * dt);
        const dampY = 1 - Math.exp(-7.0 * dt);
        camera.x = lerp(camera.x, targetX, dampX);
        camera.y = lerp(camera.y, targetY, dampY);
      },

      renderBackground(ctx, cam, lvl, time) {
        const c = cam || camera;
        const activeLevel = lvl || level;
        const w = c.width || CONFIG.WIDTH;
        const h = c.height || CONFIG.HEIGHT;
        const t = time || 0;

        // Zone blend factor based on camera center X
        const centerX = c.x + w * 0.5;
        const zone2Blend = clamp((centerX - 1500) / 500, 0, 1);
        const zone3Blend = clamp((centerX - 3650) / 450, 0, 1);

        // 1. Deep atmospheric vertical sky gradient
        const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
        skyGrad.addColorStop(0, PALETTE.bgDeep);
        skyGrad.addColorStop(0.55, PALETTE.bgMid);
        skyGrad.addColorStop(1, PALETTE.bgFar);
        ctx.fillStyle = skyGrad;
        ctx.fillRect(0, 0, w, h);

        // Subtle zone atmospheric hue wash
        if (zone2Blend > 0.01) {
          ctx.fillStyle = `rgba(27, 143, 132, ${0.07 * zone2Blend * (1 - zone3Blend)})`;
          ctx.fillRect(0, 0, w, h);
        }
        if (zone3Blend > 0.01) {
          const pulse = 0.08 + Math.sin(t * 1.4) * 0.02;
          ctx.fillStyle = `rgba(110, 32, 72, ${pulse * zone3Blend})`;
          ctx.fillRect(0, 0, w, h);
        }

        // 2. Far parallax (0.14x): Distant gothic cathedrals, lancet arches & spires
        const farScroll = c.x * 0.14;
        const farScrollY = c.y * 0.08;
        ctx.fillStyle = '#090e1a';
        for (let i = 0; i < farCathedrals.length; i++) {
          const cat = farCathedrals[i];
          const sx = cat.x - farScroll;
          if (sx + cat.w < -40 || sx > w + 40) continue;
          const baseY = h + 60 - farScrollY;
          const topY = baseY - cat.h;

          ctx.fillStyle = '#0a0f1d';
          ctx.fillRect(sx, topY, cat.w, cat.h + 80);

          // Pointed roof / spire
          if (cat.hasSpire) {
            ctx.beginPath();
            ctx.moveTo(sx + cat.w * 0.15, topY);
            ctx.lineTo(sx + cat.w * 0.5, topY - 125);
            ctx.lineTo(sx + cat.w * 0.85, topY);
            ctx.closePath();
            ctx.fill();
          } else {
            ctx.beginPath();
            ctx.moveTo(sx - 6, topY);
            ctx.lineTo(sx + cat.w * 0.5, topY - 58);
            ctx.lineTo(sx + cat.w + 6, topY);
            ctx.closePath();
            ctx.fill();
          }

          // Faint lancet stained/spectral window
          if (cat.hasWindow) {
            const winX = sx + cat.w * 0.5;
            const winY = topY + 46;
            ctx.fillStyle = zone3Blend > 0.4
              ? 'rgba(158, 107, 255, 0.07)'
              : 'rgba(78, 242, 210, 0.055)';
            ctx.beginPath();
            ctx.moveTo(winX - 14, winY + 70);
            ctx.lineTo(winX - 14, winY + 18);
            ctx.quadraticCurveTo(winX, winY - 10, winX + 14, winY + 18);
            ctx.lineTo(winX + 14, winY + 70);
            ctx.closePath();
            ctx.fill();
          }
        }

        // 3. Mid-far parallax (0.30x): Crumbling pillars, hanging chains & stalactites
        const midScroll = c.x * 0.30;
        const midScrollY = c.y * 0.18;
        for (let i = 0; i < midPillars.length; i++) {
          const pil = midPillars[i];
          const sx = pil.x - midScroll;
          if (sx + pil.w < -40 || sx > w + 40) continue;

          // Ceiling stalactite
          ctx.fillStyle = '#0f1628';
          ctx.beginPath();
          ctx.moveTo(sx - 12, -10);
          ctx.lineTo(sx + pil.w * 0.3, pil.stalactiteLen - midScrollY * 0.3);
          ctx.lineTo(sx + pil.w + 10, -10);
          ctx.closePath();
          ctx.fill();

          // Crumbling pillar silhouette
          ctx.fillStyle = '#0e1526';
          const pilTop = pil.brokenTop ? 260 - midScrollY * 0.4 : -20;
          ctx.fillRect(sx, pilTop, pil.w, h - pilTop + 100);
          if (pil.brokenTop) {
            ctx.beginPath();
            ctx.moveTo(sx, pilTop);
            ctx.lineTo(sx + pil.w * 0.35, pilTop - 22);
            ctx.lineTo(sx + pil.w * 0.7, pilTop - 8);
            ctx.lineTo(sx + pil.w, pilTop - 28);
            ctx.lineTo(sx + pil.w, pilTop + 4);
            ctx.lineTo(sx, pilTop + 4);
            ctx.closePath();
            ctx.fill();
          }

          // Hanging chain silhouette
          if (pil.hasChains) {
            const cx = sx + pil.w + 48;
            ctx.strokeStyle = 'rgba(62, 77, 112, 0.28)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(cx, 0);
            ctx.lineTo(cx + Math.sin(t * 0.8 + i) * 4, pil.chainDrop);
            ctx.stroke();
          }
        }

        // 4. Mid-near parallax (0.52x): Vaulted crypt arches & ossuary alcoves
        const nearScroll = c.x * 0.52;
        const nearScrollY = c.y * 0.35;
        for (let i = 0; i < nearVaults.length; i++) {
          const v = nearVaults[i];
          const sx = v.x - nearScroll;
          if (sx + v.archW < -60 || sx > w + 60) continue;

          ctx.strokeStyle = 'rgba(35, 44, 68, 0.55)';
          ctx.lineWidth = 18;
          const baseY = h + 80 - nearScrollY * 0.4;
          const archTop = baseY - v.archH;
          ctx.beginPath();
          ctx.moveTo(sx, baseY);
          ctx.lineTo(sx, archTop + 60);
          ctx.quadraticCurveTo(sx + v.archW * 0.5, archTop - 40, sx + v.archW, archTop + 60);
          ctx.lineTo(sx + v.archW, baseY);
          ctx.stroke();
        }

        // 5. Faint volumetric fog layers
        const fogGrad = ctx.createLinearGradient(0, h * 0.52, 0, h);
        fogGrad.addColorStop(0, 'rgba(13, 19, 34, 0)');
        fogGrad.addColorStop(
          1,
          zone3Blend > 0.5
            ? 'rgba(158, 107, 255, 0.13)'
            : 'rgba(78, 242, 210, 0.08)'
        );
        ctx.fillStyle = fogGrad;
        ctx.fillRect(0, h * 0.52, w, h * 0.48);

        // Background drifting distant embers (screen-wrapped)
        for (let i = 0; i < ambientMotes.length; i++) {
          if (i % 2 !== 0) continue;
          const m = ambientMotes[i];
          const mx = m.x - c.x * 0.65;
          const my = m.y - c.y * 0.65;
          const sx = ((mx % w) + w) % w;
          const sy = ((my % h) + h) % h;
          ctx.globalAlpha = m.alpha * 0.45;
          ctx.fillStyle = m.color;
          ctx.beginPath();
          ctx.arc(sx, sy, m.size * 0.8, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      },

      renderTiles(ctx, cam, lvl, time) {
        const c = cam || camera;
        const activeLevel = lvl || level;
        const ts = activeLevel.tileSize || 40;
        const t = time || 0;
        const camX = Math.floor(c.x + (c.shakeX || 0));
        const camY = Math.floor(c.y + (c.shakeY || 0));
        const viewW = c.width || CONFIG.WIDTH;
        const viewH = c.height || CONFIG.HEIGHT;

        ctx.save();
        ctx.translate(-camX, -camY);

        // 1. Draw Shrines & Lore Tablets (behind foreground tiles/details, in world space)
        if (activeLevel.loreTablets) {
          for (let i = 0; i < activeLevel.loreTablets.length; i++) {
            renderLoreTablet(ctx, activeLevel.loreTablets[i], t);
          }
        }
        if (activeLevel.shrines) {
          for (let i = 0; i < activeLevel.shrines.length; i++) {
            renderShrine(ctx, activeLevel.shrines[i], t);
          }
        }

        // 2. Render only visible grid tiles!
        const startCol = Math.max(0, Math.floor(camX / ts) - 1);
        const endCol = Math.min(activeLevel.cols - 1, Math.ceil((camX + viewW) / ts) + 1);
        const startRow = Math.max(0, Math.floor(camY / ts) - 1);
        const endRow = Math.min(activeLevel.rows - 1, Math.ceil((camY + viewH) / ts) + 1);

        for (let r = startRow; r <= endRow; r++) {
          for (let col = startCol; col <= endCol; col++) {
            const tile = activeLevel.grid[r][col];
            if (tile === TILES.EMPTY) continue;

            const x = col * ts;
            const y = r * ts;
            const hVal = hash2D(col, r);

            if (tile === TILES.STONE) {
              renderStoneTile(ctx, activeLevel, col, r, x, y, ts, hVal);
            } else if (tile === TILES.BRICK) {
              renderBrickTile(ctx, activeLevel, col, r, x, y, ts, hVal);
            } else if (tile === TILES.PLATFORM) {
              renderBonePlatform(ctx, activeLevel, col, r, x, y, ts, hVal);
            } else if (tile === TILES.SPIKE_UP) {
              renderSpikes(ctx, x, y, ts, true, hVal);
            } else if (tile === TILES.SPIKE_DOWN) {
              renderSpikes(ctx, x, y, ts, false, hVal);
            } else if (tile === TILES.GATE) {
              renderGateTile(ctx, activeLevel, col, r, x, y, ts, t);
            }
          }
        }

        // 3. Draw swaying hanging lanterns
        if (activeLevel.lanterns) {
          for (let i = 0; i < activeLevel.lanterns.length; i++) {
            const lan = activeLevel.lanterns[i];
            if (lan.x < camX - 120 || lan.x > camX + viewW + 120) continue;
            if (lan.y < camY - 160 || lan.y > camY + viewH + 160) continue;
            renderLantern(ctx, lan, t, i);
          }
        }

        ctx.restore();
      },

      renderForeground(ctx, cam, lvl, time) {
        const c = cam || camera;
        const activeLevel = lvl || level;
        const t = time || 0;
        const camX = c.x + (c.shakeX || 0);
        const camY = c.y + (c.shakeY || 0);
        const viewW = c.width || CONFIG.WIDTH;
        const viewH = c.height || CONFIG.HEIGHT;

        ctx.save();
        ctx.translate(-camX, -camY);

        // 1. Additive light pools from lanterns, active shrines, and locked boss gate
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';

        if (activeLevel.lanterns) {
          for (let i = 0; i < activeLevel.lanterns.length; i++) {
            const lan = activeLevel.lanterns[i];
            const tipX = lan.x + Math.sin(lan.angle) * lan.chainLen;
            const tipY = lan.y + Math.cos(lan.angle) * lan.chainLen + 10;
            if (tipX < camX - 200 || tipX > camX + viewW + 200) continue;
            if (tipY < camY - 200 || tipY > camY + viewH + 200) continue;

            const flicker = 1 + Math.sin(t * 7.5 + i * 2.3) * 0.05;
            const rad = 145 * flicker;
            const grad = ctx.createRadialGradient(tipX, tipY, 4, tipX, tipY, rad);
            grad.addColorStop(0, hexToRgba(lan.color, 0.24));
            grad.addColorStop(0.45, hexToRgba(lan.color, 0.08));
            grad.addColorStop(1, hexToRgba(lan.color, 0));
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(tipX, tipY, rad, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        if (activeLevel.shrines) {
          for (let i = 0; i < activeLevel.shrines.length; i++) {
            const sh = activeLevel.shrines[i];
            if (!sh.activated) continue;
            if (sh.x < camX - 240 || sh.x > camX + viewW + 240) continue;
            const flameY = sh.y - 44;
            const rad = 180 + Math.sin(t * 4.2 + i) * 12;
            const grad = ctx.createRadialGradient(sh.x, flameY, 8, sh.x, flameY, rad);
            grad.addColorStop(0, 'rgba(78, 242, 210, 0.28)');
            grad.addColorStop(0.5, 'rgba(78, 242, 210, 0.09)');
            grad.addColorStop(1, 'rgba(78, 242, 210, 0)');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(sh.x, flameY, rad, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        if (activeLevel.bossGateLocked) {
          const gx = 97 * (activeLevel.tileSize || 40);
          const gy = 21 * (activeLevel.tileSize || 40);
          if (gx > camX - 260 && gx < camX + viewW + 260) {
            const grad = ctx.createRadialGradient(gx, gy, 10, gx, gy, 210);
            grad.addColorStop(0, 'rgba(232, 74, 95, 0.22)');
            grad.addColorStop(0.5, 'rgba(158, 107, 255, 0.1)');
            grad.addColorStop(1, 'rgba(158, 107, 255, 0)');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(gx, gy, 210, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // 2. Slash arc smears
        for (let i = 0; i < slashArcs.length; i++) {
          const arc = slashArcs[i];
          const p = clamp(arc.life / arc.maxLife, 0, 1);
          const sweep = 1.95;
          const startA = arc.angle - sweep * 0.55;
          const endA = arc.angle + sweep * 0.55;

          ctx.save();
          ctx.translate(arc.x, arc.y);
          ctx.globalAlpha = p;

          // Outer glow arc
          ctx.strokeStyle = arc.color;
          ctx.lineWidth = 14 * p + 2;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.arc(0, 0, arc.radius, startA, endA);
          ctx.stroke();

          // Crisp pale blade crescent
          ctx.strokeStyle = arc.coreColor;
          ctx.lineWidth = 5 * p + 1;
          ctx.beginPath();
          ctx.arc(0, 0, arc.radius + 3, startA + 0.14, endA - 0.14);
          ctx.stroke();

          ctx.restore();
        }

        // 3. Expanding shockwaves
        for (let i = 0; i < shockwaves.length; i++) {
          const sw = shockwaves[i];
          const progress = 1 - clamp(sw.life / sw.maxLife, 0, 1);
          const curR = lerp(sw.radius, sw.maxRadius, 1 - Math.pow(1 - progress, 2));
          ctx.globalAlpha = (1 - progress) * 0.85;
          ctx.strokeStyle = sw.color;
          ctx.lineWidth = Math.max(1, sw.lineWidth * (1 - progress));
          ctx.beginPath();
          ctx.arc(sw.x, sw.y, curR, 0, Math.PI * 2);
          ctx.stroke();
        }

        // 4. Pooled combat & soul particles (glowing pass)
        for (let i = 0; i < MAX_PARTICLES; i++) {
          const p = particles[i];
          if (!p.active) continue;
          if (p.x < camX - 40 || p.x > camX + viewW + 40) continue;
          if (p.y < camY - 40 || p.y > camY + viewH + 40) continue;
          const alpha = clamp(p.life / p.maxLife, 0, 1);
          ctx.globalAlpha = alpha;
          ctx.fillStyle = p.color;
          if (p.shape === 'spark') {
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate(Math.atan2(p.vy, p.vx));
            ctx.fillRect(-p.size * 1.6, -p.size * 0.4, p.size * 3.2, p.size * 0.8);
            ctx.restore();
          } else {
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size * (0.45 + 0.55 * alpha), 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // Foreground ambient motes
        for (let i = 0; i < ambientMotes.length; i++) {
          if (i % 2 === 0) continue;
          const m = ambientMotes[i];
          if (m.x < camX - 20 || m.x > camX + viewW + 20) continue;
          if (m.y < camY - 20 || m.y > camY + viewH + 20) continue;
          ctx.globalAlpha = m.alpha * (0.65 + 0.35 * Math.sin(m.phase * 2));
          ctx.fillStyle = m.color;
          ctx.beginPath();
          ctx.arc(m.x, m.y, m.size, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.restore(); // end lighter blend
        ctx.restore(); // end camera transform

        // 5. Soft atmospheric edge vignette in screen space
        const vig = ctx.createRadialGradient(
          viewW * 0.5,
          viewH * 0.5,
          viewW * 0.28,
          viewW * 0.5,
          viewH * 0.5,
          viewW * 0.72
        );
        vig.addColorStop(0, 'rgba(6, 8, 14, 0)');
        vig.addColorStop(1, 'rgba(4, 6, 11, 0.62)');
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, viewW, viewH);
      },
    };

    ReaperGame.World._activeWorld = world;
    return world;
  }

  // ---------------------------------------------------------------------------
  // TILE & PROP RENDERING HELPERS
  // ---------------------------------------------------------------------------
  function renderStoneTile(ctx, level, col, row, x, y, ts, h) {
    ctx.fillStyle = h > 0.65 ? '#1b2236' : PALETTE.stoneDark;
    ctx.fillRect(x, y, ts, ts);

    // Subtle interior block bevel & stone cracks
    if (h > 0.35) {
      ctx.fillStyle = PALETTE.stoneMid;
      ctx.fillRect(x + 4, y + 4, ts - 8, ts - 8);
    }

    if (h < 0.22) {
      ctx.strokeStyle = '#0e1320';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x + 8, y + 10);
      ctx.lineTo(x + 19, y + 20);
      ctx.lineTo(x + 15, y + 31);
      ctx.stroke();
    }

    // Exposed surface edge highlights & mossy/ash accents
    const topOpen = !level.isSolidAt(col, row - 1);
    const botOpen = !level.isSolidAt(col, row + 1);
    const leftOpen = !level.isSolidAt(col - 1, row);
    const rightOpen = !level.isSolidAt(col + 1, row);

    if (topOpen) {
      ctx.fillStyle = PALETTE.stoneEdge;
      ctx.fillRect(x, y, ts, 4);
      // Mossy / pale ash crypt tuft
      if (h > 0.45) {
        ctx.fillStyle = '#255e5a';
        ctx.fillRect(x + 5, y, 14, 3);
        ctx.fillStyle = 'rgba(78, 242, 210, 0.22)';
        ctx.fillRect(x + 7, y, 8, 2);
      }
    }
    if (botOpen) {
      ctx.fillStyle = '#0c101b';
      ctx.fillRect(x, y + ts - 4, ts, 4);
    }
    if (leftOpen) {
      ctx.fillStyle = PALETTE.stoneEdge;
      ctx.fillRect(x, y, 3, ts);
    }
    if (rightOpen) {
      ctx.fillStyle = '#111625';
      ctx.fillRect(x + ts - 3, y, 3, ts);
    }
  }

  function renderBrickTile(ctx, level, col, row, x, y, ts, h) {
    ctx.fillStyle = PALETTE.brickMid;
    ctx.fillRect(x, y, ts, ts);

    // Masonry courses & mortar
    ctx.fillStyle = '#191526';
    ctx.fillRect(x, y + ts * 0.5 - 1, ts, 2);
    const offset = row % 2 === 0 ? ts * 0.5 : ts * 0.25;
    ctx.fillRect(x + offset, y, 2, ts * 0.5);
    ctx.fillRect(x + ((offset + ts * 0.5) % ts), y + ts * 0.5, 2, ts * 0.5);

    // Carved skull relief on select bricks
    if (h > 0.84) {
      const cx = x + ts * 0.5;
      const cy = y + ts * 0.5;
      ctx.fillStyle = '#3b3354';
      ctx.beginPath();
      ctx.arc(cx, cy - 2, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(cx - 4, cy + 2, 8, 5);
      ctx.fillStyle = '#14111f';
      ctx.fillRect(cx - 4, cy - 3, 2.5, 2.5);
      ctx.fillRect(cx + 1.5, cy - 3, 2.5, 2.5);
    }

    const topOpen = !level.isSolidAt(col, row - 1);
    const leftOpen = !level.isSolidAt(col - 1, row);
    if (topOpen) {
      ctx.fillStyle = PALETTE.brickEdge;
      ctx.fillRect(x, y, ts, 4);
    }
    if (leftOpen) {
      ctx.fillStyle = PALETTE.brickEdge;
      ctx.fillRect(x, y, 2, ts);
    }
  }

  function renderBonePlatform(ctx, level, col, row, x, y, ts, h) {
    const leftConn = level.isOneWayAt(col - 1, row) || level.isSolidAt(col - 1, row);
    const rightConn = level.isOneWayAt(col + 1, row) || level.isSolidAt(col + 1, row);

    // Under-shadow bracket
    ctx.fillStyle = 'rgba(8, 10, 18, 0.7)';
    ctx.fillRect(x + 2, y + 10, ts - 4, 6);

    // Carved pale bone slab
    ctx.fillStyle = PALETTE.boneShadow;
    ctx.fillRect(x, y + 3, ts, 9);
    ctx.fillStyle = PALETTE.bone;
    ctx.fillRect(x, y, ts, 5);

    // Joint notches / rib studs
    ctx.fillStyle = '#6f675d';
    if (!leftConn) {
      ctx.fillRect(x + 2, y + 10, 6, 8);
    }
    if (!rightConn) {
      ctx.fillRect(x + ts - 8, y + 10, 6, 8);
    }
    if (h > 0.4) {
      ctx.fillRect(x + ts * 0.45, y + 1, 2, 7);
    }
  }

  function renderSpikes(ctx, x, y, ts, pointUp, h) {
    const count = 3;
    const sw = ts / count;
    for (let i = 0; i < count; i++) {
      const sx = x + i * sw;
      const tipJitter = ((i === 1 ? -4 : 0) + (h - 0.5) * 3);
      if (pointUp) {
        const baseY = y + ts;
        const tipY = y + 8 + tipJitter;
        // Shadow half
        ctx.fillStyle = PALETTE.boneShadow;
        ctx.beginPath();
        ctx.moveTo(sx + 1, baseY);
        ctx.lineTo(sx + sw * 0.5, tipY);
        ctx.lineTo(sx + sw - 1, baseY);
        ctx.closePath();
        ctx.fill();

        // Lit left facet
        ctx.fillStyle = PALETTE.bone;
        ctx.beginPath();
        ctx.moveTo(sx + 1, baseY);
        ctx.lineTo(sx + sw * 0.5, tipY);
        ctx.lineTo(sx + sw * 0.5, baseY);
        ctx.closePath();
        ctx.fill();

        // Crimson base accent
        ctx.fillStyle = 'rgba(232, 74, 95, 0.35)';
        ctx.fillRect(sx + 2, baseY - 4, sw - 4, 4);
      } else {
        const baseY = y;
        const tipY = y + ts - 8 - tipJitter;
        ctx.fillStyle = PALETTE.boneShadow;
        ctx.beginPath();
        ctx.moveTo(sx + 1, baseY);
        ctx.lineTo(sx + sw * 0.5, tipY);
        ctx.lineTo(sx + sw - 1, baseY);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = PALETTE.bone;
        ctx.beginPath();
        ctx.moveTo(sx + 1, baseY);
        ctx.lineTo(sx + sw * 0.5, tipY);
        ctx.lineTo(sx + sw * 0.5, baseY);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  function renderGateTile(ctx, level, col, row, x, y, ts, time) {
    if (level.isSolidAt(col, row)) {
      const pulse = 0.72 + Math.sin(time * 7 + row * 0.7) * 0.28;
      // Spectral energy barrier
      ctx.fillStyle = `rgba(232, 74, 95, ${0.18 * pulse})`;
      ctx.fillRect(x + 4, y, ts - 8, ts);

      // Twin glowing vertical spectral bars
      ctx.fillStyle = `rgba(232, 74, 95, ${0.85 * pulse})`;
      ctx.fillRect(x + 9, y, 5, ts);
      ctx.fillRect(x + ts - 14, y, 5, ts);

      ctx.fillStyle = `rgba(255, 220, 225, ${0.85 * pulse})`;
      ctx.fillRect(x + 11, y, 2, ts);
      ctx.fillRect(x + ts - 12, y, 2, ts);

      // Horizontal rune lock bands every other row
      if (row % 2 === 0) {
        ctx.fillStyle = `rgba(158, 107, 255, ${0.65 * pulse})`;
        ctx.fillRect(x + 4, y + ts * 0.5 - 2, ts - 8, 4);
      }
    } else {
      // Retracted / shattered gate frame silhouettes
      ctx.fillStyle = 'rgba(62, 77, 112, 0.25)';
      ctx.fillRect(x + 6, y, 4, ts);
      ctx.fillRect(x + ts - 10, y, 4, ts);
      if (row === 17) {
        // Top retracted bar teeth
        ctx.fillStyle = PALETTE.stoneEdge;
        ctx.fillRect(x + 4, y, ts - 8, 8);
      }
    }
  }

  function renderShrine(ctx, shrine, time) {
    const x = shrine.x;
    const y = shrine.y;

    // Stepped stone pedestal
    ctx.fillStyle = PALETTE.stoneMid;
    ctx.fillRect(x - 24, y - 10, 48, 10);
    ctx.fillStyle = PALETTE.stoneEdge;
    ctx.fillRect(x - 24, y - 10, 48, 3);

    // Ornate gothic pillar & basin
    ctx.fillStyle = PALETTE.brickMid;
    ctx.fillRect(x - 14, y - 34, 28, 24);
    ctx.fillStyle = PALETTE.boneShadow;
    ctx.fillRect(x - 18, y - 38, 36, 6);

    // Carved skull crest on pedestal
    ctx.fillStyle = shrine.activated ? PALETTE.bone : '#6c6878';
    ctx.beginPath();
    ctx.arc(x, y - 22, 6, 0, Math.PI * 2);
    ctx.fill();

    if (shrine.activated) {
      const flick = Math.sin(time * 9 + x) * 3;
      const sway = Math.cos(time * 6 + x) * 2;
      // Outer cyan spirit flame
      ctx.fillStyle = 'rgba(78, 242, 210, 0.78)';
      ctx.beginPath();
      ctx.moveTo(x - 11, y - 38);
      ctx.quadraticCurveTo(x - 12, y - 58, x + sway, y - 70 - flick);
      ctx.quadraticCurveTo(x + 12, y - 58, x + 11, y - 38);
      ctx.closePath();
      ctx.fill();

      // Inner white-cyan core
      ctx.fillStyle = PALETTE.scytheBlade;
      ctx.beginPath();
      ctx.moveTo(x - 5, y - 38);
      ctx.quadraticCurveTo(x - 4, y - 50, x + sway * 0.5, y - 58 - flick * 0.5);
      ctx.quadraticCurveTo(x + 4, y - 50, x + 5, y - 38);
      ctx.closePath();
      ctx.fill();
    } else {
      // Dormant dim ember
      ctx.fillStyle = 'rgba(78, 242, 210, 0.2)';
      ctx.beginPath();
      ctx.arc(x, y - 42, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function renderLoreTablet(ctx, tablet, time) {
    const x = tablet.x;
    const y = tablet.y;
    const pulse = 0.55 + Math.sin(time * 3.1 + x * 0.05) * 0.25;

    // Base plinth
    ctx.fillStyle = PALETTE.stoneMid;
    ctx.fillRect(x - 18, y - 8, 36, 8);

    // Pointed gothic stone stele
    ctx.fillStyle = '#20263b';
    ctx.beginPath();
    ctx.moveTo(x - 14, y - 8);
    ctx.lineTo(x - 13, y - 46);
    ctx.lineTo(x, y - 58);
    ctx.lineTo(x + 13, y - 46);
    ctx.lineTo(x + 14, y - 8);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = PALETTE.stoneEdge;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Glowing etched rune lines
    ctx.fillStyle = `rgba(78, 242, 210, ${pulse})`;
    ctx.fillRect(x - 7, y - 40, 14, 2);
    ctx.fillRect(x - 8, y - 33, 16, 2);
    ctx.fillRect(x - 5, y - 26, 10, 2);
    ctx.fillRect(x - 7, y - 19, 14, 2);
  }

  function renderLantern(ctx, lan, time, idx) {
    const tipX = lan.x + Math.sin(lan.angle) * lan.chainLen;
    const tipY = lan.y + Math.cos(lan.angle) * lan.chainLen;

    // Iron chain
    ctx.strokeStyle = '#38435e';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(lan.x, lan.y);
    ctx.lineTo(tipX, tipY);
    ctx.stroke();

    // Wrought-iron lantern cage
    ctx.save();
    ctx.translate(tipX, tipY);
    ctx.rotate(-lan.angle * 0.7);

    ctx.fillStyle = '#121724';
    ctx.fillRect(-7, 0, 14, 4);
    ctx.fillRect(-6, 16, 12, 3);
    ctx.strokeStyle = '#3e4d70';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(-6, 4, 12, 12);

    // Flickering lantern core
    const flick = 0.8 + Math.sin(time * 8 + idx * 1.9) * 0.2;
    ctx.fillStyle = hexToRgba(lan.color, 0.85 * flick);
    ctx.beginPath();
    ctx.arc(0, 10, 4.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#fff9e8';
    ctx.beginPath();
    ctx.arc(0, 10, 2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  // Static facade forwarding to active world instance so both
  // `game.world.method(...)` and `ReaperGame.World.method(...)` work seamlessly.
  function withActive(fnName, args) {
    const w = ReaperGame.World._activeWorld;
    if (w && typeof w[fnName] === 'function') {
      return w[fnName].apply(w, args);
    }
    return undefined;
  }

  ReaperGame.World = {
    _activeWorld: null,
    createWorld,
    update(dt, game) {
      const target = (game && game.world) || ReaperGame.World._activeWorld;
      if (target) target.update(dt, game);
    },
    updateCamera(dt, player, level) {
      return withActive('updateCamera', [dt, player, level]);
    },
    renderBackground(ctx, camera, level, time) {
      return withActive('renderBackground', [ctx, camera, level, time]);
    },
    renderTiles(ctx, camera, level, time) {
      return withActive('renderTiles', [ctx, camera, level, time]);
    },
    renderForeground(ctx, camera, level, time) {
      return withActive('renderForeground', [ctx, camera, level, time]);
    },
    triggerHitstop(duration) {
      return withActive('triggerHitstop', [duration]);
    },
    triggerShake(intensity, duration) {
      return withActive('triggerShake', [intensity, duration]);
    },
    addSlashArc() {
      return withActive('addSlashArc', arguments);
    },
    addShockwave() {
      return withActive('addShockwave', arguments);
    },
    spawnParticles(x, y, opts) {
      return withActive('spawnParticles', [x, y, opts]);
    },
    isHitstopped() {
      return !!withActive('isHitstopped', []);
    },
  };
})(window);
