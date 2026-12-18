(function (global) {
  'use strict';

  const ReaperGame = (global.ReaperGame = global.ReaperGame || {});

  const uiState = {
    buttons: [],
    bossBarAlpha: 0,
    bossTrailHp: -1,
    displayedSoul: 0,
    lastFrameTime: 0,
  };

  function getRefs() {
    return {
      CONFIG: ReaperGame.CONFIG,
      STATE: ReaperGame.STATE,
      PALETTE: ReaperGame.PALETTE,
      PHYSICS: ReaperGame.PHYSICS,
      Audio: ReaperGame.Audio,
    };
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }

  function formatTime(seconds) {
    const s = Math.max(0, seconds || 0);
    const mins = Math.floor(s / 60);
    const secs = Math.floor(s % 60);
    const tenths = Math.floor((s * 10) % 10);
    return (
      String(mins).padStart(2, '0') +
      ':' +
      String(secs).padStart(2, '0') +
      '.' +
      tenths
    );
  }

  function wrapText(ctx, text, maxWidth) {
    const words = String(text || '').split(/\s+/);
    const lines = [];
    let current = '';
    for (let i = 0; i < words.length; i++) {
      const test = current ? current + ' ' + words[i] : words[i];
      if (ctx.measureText(test).width > maxWidth && current) {
        lines.push(current);
        current = words[i];
      } else {
        current = test;
      }
    }
    if (current) lines.push(current);
    return lines;
  }

  function drawButton(ctx, opts) {
    const { PALETTE } = getRefs();
    const { id, x, y, w, h, label, sublabel, accent, onClick } = opts;
    const strokeCol = accent || PALETTE.soulCyan;

    uiState.buttons.push({ id, x, y, w, h, onClick });

    ctx.save();
    roundRectPath(ctx, x, y, w, h, 8);
    const bgGrad = ctx.createLinearGradient(x, y, x, y + h);
    bgGrad.addColorStop(0, 'rgba(22, 30, 48, 0.92)');
    bgGrad.addColorStop(1, 'rgba(10, 14, 24, 0.96)');
    ctx.fillStyle = bgGrad;
    ctx.fill();

    ctx.lineWidth = 1.8;
    ctx.strokeStyle = strokeCol;
    ctx.shadowColor = strokeCol;
    ctx.shadowBlur = 10;
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Inner filigree line
    roundRectPath(ctx, x + 4, y + 4, w - 8, h - 8, 5);
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(240, 236, 225, 0.16)';
    ctx.stroke();

    ctx.fillStyle = PALETTE.textLight;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 17px Cinzel, Georgia, serif';
    ctx.fillText(label, x + w * 0.5, sublabel ? y + h * 0.42 : y + h * 0.5);

    if (sublabel) {
      ctx.fillStyle = PALETTE.textMuted;
      ctx.font = '500 11px Inter, system-ui, sans-serif';
      ctx.fillText(sublabel, x + w * 0.5, y + h * 0.72);
    }

    ctx.restore();
  }

  function renderSoulVessel(ctx, player, time) {
    const { PALETTE, PHYSICS } = getRefs();
    const cx = 56;
    const cy = 54;
    const r = 30;
    const maxSoul = player.maxSoul || PHYSICS.PLAYER_MAX_SOUL || 100;
    const targetPct = Math.max(0, Math.min(1, (player.soul || 0) / maxSoul));
    uiState.displayedSoul += (targetPct - uiState.displayedSoul) * 0.18;
    const pct = uiState.displayedSoul;
    const canCast = (player.soul || 0) >= (PHYSICS.CAST_COST || 33);

    ctx.save();

    // Ready glow behind vessel
    if (canCast) {
      const pulse = 0.7 + 0.3 * Math.sin(time * 5);
      const aura = ctx.createRadialGradient(cx, cy, r * 0.5, cx, cy, r + 18);
      aura.addColorStop(0, `rgba(78, 242, 210, ${0.42 * pulse})`);
      aura.addColorStop(1, 'rgba(78, 242, 210, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(cx, cy, r + 18, 0, Math.PI * 2);
      ctx.fill();
    }

    // Vessel dark obsidian interior
    ctx.fillStyle = '#090d17';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    // Clipped animated liquid inside orb
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r - 3, 0, Math.PI * 2);
    ctx.clip();

    if (pct > 0.01) {
      const surfaceY = cy + (r - 3) - pct * (r * 2 - 6);
      const liqGrad = ctx.createLinearGradient(cx, surfaceY - 4, cx, cy + r);
      liqGrad.addColorStop(0, canCast ? '#9efff0' : PALETTE.soulCyan);
      liqGrad.addColorStop(0.35, PALETTE.soulCyan);
      liqGrad.addColorStop(1, PALETTE.soulDeep);
      ctx.fillStyle = liqGrad;

      ctx.beginPath();
      ctx.moveTo(cx - r, cy + r);
      ctx.lineTo(cx - r, surfaceY);
      for (let x = -r; x <= r; x += 4) {
        const wave = Math.sin(time * 4.5 + x * 0.12) * 2.4;
        ctx.lineTo(cx + x, surfaceY + wave);
      }
      ctx.lineTo(cx + r, cy + r);
      ctx.closePath();
      ctx.fill();

      // Rising micro-bubbles when ready
      if (canCast) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
        for (let b = 0; b < 3; b++) {
          const bx = cx - 10 + b * 10 + Math.sin(time * 3 + b) * 2;
          const by = cy + r - 6 - ((time * 24 + b * 14) % Math.max(8, pct * 48));
          if (by > surfaceY + 2) {
            ctx.beginPath();
            ctx.arc(bx, by, 1.5, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    }

    // Specular glass crescent highlight
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, cy, r - 7, Math.PI * 1.12, Math.PI * 1.48);
    ctx.stroke();
    ctx.restore();

    // Ornate iron & bone rim
    ctx.strokeStyle = canCast ? PALETTE.soulCyan : '#4a5778';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();

    // Gothic crown filigree atop the orb
    ctx.fillStyle = PALETTE.bone;
    ctx.strokeStyle = '#2e3852';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx - 10, cy - r + 1);
    ctx.lineTo(cx - 6, cy - r - 9);
    ctx.lineTo(cx, cy - r - 4);
    ctx.lineTo(cx + 6, cy - r - 9);
    ctx.lineTo(cx + 10, cy - r + 1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Subtle soul readout
    ctx.fillStyle = PALETTE.textLight;
    ctx.font = '700 12px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,0.85)';
    ctx.shadowBlur = 4;
    ctx.fillText(String(Math.floor(player.soul || 0)), cx, cy + 2);
    ctx.restore();
  }

  function renderSoulMask(ctx, cx, cy, filled, lowHpPulse) {
    const { PALETTE } = getRefs();
    ctx.save();
    ctx.translate(cx, cy);
    if (lowHpPulse) {
      const s = 1 + 0.08 * Math.sin(lowHpPulse * 9);
      ctx.scale(s, s);
    }

    if (filled) {
      ctx.shadowColor = lowHpPulse ? PALETTE.crimson : 'rgba(78, 242, 210, 0.55)';
      ctx.shadowBlur = lowHpPulse ? 10 : 7;
    }

    // Carved skull mask outline
    ctx.beginPath();
    ctx.moveTo(-10, -10);
    ctx.lineTo(-5, -14);
    ctx.lineTo(0, -10);
    ctx.lineTo(5, -14);
    ctx.lineTo(10, -10);
    ctx.quadraticCurveTo(13, 0, 8, 9);
    ctx.lineTo(3, 13);
    ctx.lineTo(-3, 13);
    ctx.lineTo(-8, 9);
    ctx.quadraticCurveTo(-13, 0, -10, -10);
    ctx.closePath();

    ctx.fillStyle = filled ? PALETTE.bone : 'rgba(17, 22, 34, 0.85)';
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = filled ? '#cfc6b6' : '#3a4663';
    ctx.stroke();
    ctx.shadowBlur = 0;

    if (filled) {
      // Hollow eye sockets
      ctx.fillStyle = '#0c101b';
      ctx.beginPath();
      ctx.ellipse(-4, -1, 2.5, 3.4, -0.15, 0, Math.PI * 2);
      ctx.ellipse(4, -1, 2.5, 3.4, 0.15, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Cracked empty socket
      ctx.strokeStyle = '#536285';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(-5, -8);
      ctx.lineTo(-1, -2);
      ctx.lineTo(3, 2);
      ctx.lineTo(1, 9);
      ctx.stroke();
    }

    ctx.restore();
  }

  function renderAbilityPills(ctx, player, time) {
    const { PALETTE, PHYSICS, Audio } = getRefs();
    const pills = [
      {
        key: 'F',
        label: 'Heal',
        ready:
          (player.soul || 0) >= (PHYSICS.HEAL_COST || 33) &&
          (player.hp || 0) < (player.maxHp || 5),
        progress: player.isHealing
          ? Math.min(1, (player.healTimer || 0) / (PHYSICS.HEAL_CHANNEL_TIME || 0.72))
          : 0,
        accent: PALETTE.soulCyan,
      },
      {
        key: 'E',
        label: 'Bolt',
        ready: (player.soul || 0) >= (PHYSICS.CAST_COST || 33),
        progress: 0,
        accent: PALETTE.soulCyan,
      },
      {
        key: 'Shift',
        label: 'Dash',
        ready:
          (player.dashCooldown || 0) <= 0 &&
          (player.onGround || player.canAirDash !== false),
        progress:
          (player.dashCooldown || 0) > 0
            ? Math.max(
                0,
                1 - (player.dashCooldown || 0) / (PHYSICS.DASH_COOLDOWN || 0.48)
              )
            : 0,
        accent: PALETTE.wraithViolet,
      },
    ];

    let px = 104;
    const py = 69;

    ctx.save();
    for (let i = 0; i < pills.length; i++) {
      const p = pills[i];
      const pw = p.key.length > 2 ? 90 : 74;
      const ph = 22;

      roundRectPath(ctx, px, py, pw, ph, 5);
      ctx.fillStyle = p.ready ? 'rgba(18, 28, 44, 0.88)' : 'rgba(10, 14, 22, 0.72)';
      ctx.fill();
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = p.ready ? p.accent : 'rgba(90, 105, 138, 0.38)';
      ctx.stroke();

      if (p.progress > 0) {
        ctx.save();
        roundRectPath(ctx, px + 1, py + ph - 4, (pw - 2) * p.progress, 3, 2);
        ctx.fillStyle = p.accent;
        ctx.fill();
        ctx.restore();
      }

      ctx.font = '700 10px Inter, system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = p.ready ? p.accent : PALETTE.textMuted;
      ctx.fillText('[' + p.key + ']', px + 6, py + ph * 0.5);

      ctx.font = '500 11px Inter, system-ui, sans-serif';
      ctx.fillStyle = p.ready ? PALETTE.textLight : 'rgba(152, 163, 189, 0.55)';
      const keyW = ctx.measureText('[' + p.key + '] ').width;
      ctx.fillText(p.label, px + 6 + keyW, py + ph * 0.5);

      px += pw + 8;
    }

    // Top-right subtle audio & pause indicator
    const muted = Audio && typeof Audio.isMuted === 'function' ? Audio.isMuted() : false;
    const topRightX = (ReaperGame.CONFIG.WIDTH || 1280) - 24;
    const badgeW = 196;
    const badgeH = 28;
    roundRectPath(ctx, topRightX - badgeW, 20, badgeW, badgeH, 6);
    ctx.fillStyle = 'rgba(10, 14, 24, 0.72)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(152, 163, 189, 0.25)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.font = '500 11px Inter, system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = muted ? PALETTE.crimson : PALETTE.textMuted;
    ctx.fillText(
      (muted ? '[M] Muted' : '[M] Sound') + '   •   [Esc] Pause',
      topRightX - 10,
      34
    );

    ctx.restore();
  }

  function renderBossBar(ctx, game) {
    const { CONFIG, PALETTE } = getRefs();
    const level = game.level;
    const boss1 = game.entities && game.entities.boss;
    const boss2 = game.entities && game.entities.boss2;
    const showBoss2 = Boolean(level && level.boss2GateLocked && !level.boss2Defeated && boss2);
    const showBoss1 = Boolean(level && level.bossGateLocked && !level.bossDefeated && boss1);
    const boss = showBoss2 ? boss2 : boss1;
    const show = showBoss2 || showBoss1;

    uiState.bossBarAlpha += ((show ? 1 : 0) - uiState.bossBarAlpha) * 0.12;
    if (uiState.bossBarAlpha < 0.02 || !boss) return;

    if (uiState.bossTrailHp < 0 || uiState.bossTrailHp < boss.hp) {
      uiState.bossTrailHp = boss.hp;
    } else {
      uiState.bossTrailHp += (boss.hp - uiState.bossTrailHp) * 0.06;
    }

    const barW = 540;
    const barH = 14;
    const x = (CONFIG.WIDTH - barW) * 0.5;
    const y = CONFIG.HEIGHT - 54;
    const hpPct = Math.max(0, Math.min(1, boss.hp / (boss.maxHp || 28)));
    const trailPct = Math.max(hpPct, Math.min(1, uiState.bossTrailHp / (boss.maxHp || 28)));

    ctx.save();
    ctx.globalAlpha = uiState.bossBarAlpha;

    // Boss Nameplate
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.font = '700 16px Cinzel, Georgia, serif';
    ctx.fillStyle = PALETTE.textLight;
    ctx.shadowColor = boss.phase2 ? PALETTE.wraithViolet : PALETTE.crimson;
    ctx.shadowBlur = 10;
    const baseTitle = boss.name || 'THE FALLEN WARDEN';
    const title = boss.phase2 ? `${baseTitle}  —  WRATH UNBOUND` : baseTitle;
    ctx.fillText(title, CONFIG.WIDTH * 0.5, y - 8);
    ctx.shadowBlur = 0;

    // Outer gothic frame
    roundRectPath(ctx, x - 6, y - 4, barW + 12, barH + 8, 4);
    ctx.fillStyle = 'rgba(8, 10, 18, 0.88)';
    ctx.fill();
    ctx.strokeStyle = boss.phase2 ? PALETTE.wraithViolet : '#6b2839';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Damage trail bar
    if (trailPct > 0) {
      ctx.fillStyle = 'rgba(247, 168, 68, 0.72)';
      ctx.fillRect(x, y, barW * trailPct, barH);
    }

    // Active boss HP fill
    if (hpPct > 0) {
      const grad = ctx.createLinearGradient(x, y, x + barW, y);
      if (boss.phase2) {
        grad.addColorStop(0, '#7c3aed');
        grad.addColorStop(0.5, PALETTE.wraithViolet);
        grad.addColorStop(1, PALETTE.crimson);
      } else {
        grad.addColorStop(0, '#9e1c34');
        grad.addColorStop(1, PALETTE.crimson);
      }
      ctx.fillStyle = grad;
      ctx.fillRect(x, y, barW * hpPct, barH);
    }

    ctx.restore();
  }

  function renderPromptsAndLore(ctx, game) {
    const { CONFIG, PALETTE } = getRefs();
    const bossBarVisible = Boolean(
      game.level && game.level.bossGateLocked && !game.level.bossDefeated
    );

    if (game.loreText) {
      const parts = String(game.loreText).split(' — ');
      const title = parts.length > 1 ? parts[0] : 'STONE TABLET';
      const body = parts.length > 1 ? parts.slice(1).join(' — ') : game.loreText;

      const boxW = 660;
      ctx.save();
      ctx.font = '400 15px Inter, system-ui, sans-serif';
      const lines = wrapText(ctx, body, boxW - 56);
      const boxH = 66 + lines.length * 22;
      const x = (CONFIG.WIDTH - boxW) * 0.5;
      const y = (bossBarVisible ? CONFIG.HEIGHT - 102 : CONFIG.HEIGHT - 36) - boxH;

      roundRectPath(ctx, x, y, boxW, boxH, 10);
      ctx.fillStyle = 'rgba(9, 13, 24, 0.94)';
      ctx.fill();
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = PALETTE.soulCyan;
      ctx.shadowColor = 'rgba(78, 242, 210, 0.3)';
      ctx.shadowBlur = 14;
      ctx.stroke();
      ctx.shadowBlur = 0;

      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.font = '700 15px Cinzel, Georgia, serif';
      ctx.fillStyle = PALETTE.soulCyan;
      ctx.fillText(title, CONFIG.WIDTH * 0.5, y + 14);

      ctx.font = '400 15px Inter, system-ui, sans-serif';
      ctx.fillStyle = PALETTE.textLight;
      for (let i = 0; i < lines.length; i++) {
        ctx.fillText(lines[i], CONFIG.WIDTH * 0.5, y + 40 + i * 22);
      }

      ctx.font = '500 11px Inter, system-ui, sans-serif';
      ctx.fillStyle = PALETTE.textMuted;
      ctx.fillText('[W / Enter] Dismiss', CONFIG.WIDTH * 0.5, y + boxH - 18);
      ctx.restore();
      return;
    }

    if (game.activePrompt) {
      ctx.save();
      ctx.font = '600 13px Inter, system-ui, sans-serif';
      const textW = ctx.measureText(game.activePrompt).width;
      const pw = Math.max(210, textW + 44);
      const ph = 32;
      const px = (CONFIG.WIDTH - pw) * 0.5;
      const py = bossBarVisible ? CONFIG.HEIGHT - 124 : CONFIG.HEIGHT - 56;

      roundRectPath(ctx, px, py, pw, ph, 16);
      ctx.fillStyle = 'rgba(10, 15, 27, 0.88)';
      ctx.fill();
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = PALETTE.soulCyan;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = PALETTE.textLight;
      ctx.fillText(game.activePrompt, CONFIG.WIDTH * 0.5, py + ph * 0.5);
      ctx.restore();
    }
  }

  function renderHUD(ctx, game) {
    if (!game || !game.player) return;
    const player = game.player;
    const maxHp = player.maxHp || 5;
    const hp = Math.max(0, player.hp || 0);

    renderSoulVessel(ctx, player, game.time || 0);

    for (let i = 0; i < maxHp; i++) {
      const mx = 114 + i * 34;
      const my = 40;
      const lowPulse = hp === 1 && i === 0 ? game.time || 1 : 0;
      renderSoulMask(ctx, mx, my, i < hp, lowPulse);
    }

    renderAbilityPills(ctx, player, game.time || 0);
    renderBossBar(ctx, game);
    renderPromptsAndLore(ctx, game);
  }

  function drawCrestEmblem(ctx, cx, cy, color, cracked) {
    const { PALETTE } = getRefs();
    ctx.save();
    ctx.translate(cx, cy);

    // Crossed scythe arcs
    ctx.strokeStyle = color || PALETTE.soulCyan;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-26, 16);
    ctx.lineTo(18, -18);
    ctx.quadraticCurveTo(30, -24, 34, -8);
    ctx.moveTo(26, 16);
    ctx.lineTo(-18, -18);
    ctx.quadraticCurveTo(-30, -24, -34, -8);
    ctx.stroke();

    // Central skull mask
    ctx.fillStyle = cracked ? '#23293b' : PALETTE.bone;
    ctx.strokeStyle = color || PALETTE.soulCyan;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, -2, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#090d16';
    ctx.beginPath();
    ctx.ellipse(-4.5, -2, 3, 3.8, 0, 0, Math.PI * 2);
    ctx.ellipse(4.5, -2, 3, 3.8, 0, 0, Math.PI * 2);
    ctx.fill();

    if (cracked) {
      ctx.strokeStyle = PALETTE.crimson;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-6, -13);
      ctx.lineTo(1, -3);
      ctx.lineTo(-3, 5);
      ctx.lineTo(4, 11);
      ctx.stroke();
    }

    ctx.restore();
  }

  function renderTitleOverlay(ctx, game) {
    const { CONFIG, PALETTE, STATE } = getRefs();
    const cx = CONFIG.WIDTH * 0.5;
    const t = game.time || 0;

    ctx.save();
    const grad = ctx.createRadialGradient(cx, 240, 60, cx, CONFIG.HEIGHT * 0.5, 760);
    grad.addColorStop(0, 'rgba(8, 12, 22, 0.55)');
    grad.addColorStop(1, 'rgba(4, 6, 11, 0.90)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, CONFIG.WIDTH, CONFIG.HEIGHT);

    drawCrestEmblem(ctx, cx, 108 + Math.sin(t * 1.8) * 3, PALETTE.soulCyan, false);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 60px Cinzel, Georgia, serif';
    ctx.fillStyle = PALETTE.textLight;
    ctx.shadowColor = 'rgba(78, 242, 210, 0.45)';
    ctx.shadowBlur = 22;
    ctx.fillText(CONFIG.TITLE || 'HOLLOW REAPER', cx, 178);
    ctx.shadowBlur = 0;

    ctx.font = '600 17px Cinzel, Georgia, serif';
    ctx.fillStyle = PALETTE.soulCyan;
    ctx.fillText((CONFIG.SUBTITLE || 'Descent of the Pale Scythe').toUpperCase(), cx, 222);

    // Decorative divider
    ctx.strokeStyle = 'rgba(78, 242, 210, 0.35)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(cx - 200, 246);
    ctx.lineTo(cx + 200, 246);
    ctx.stroke();

    // Controls card
    const cardW = 640;
    const cardH = 232;
    const cardX = cx - cardW * 0.5;
    const cardY = 268;
    roundRectPath(ctx, cardX, cardY, cardW, cardH, 10);
    ctx.fillStyle = 'rgba(10, 14, 24, 0.86)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(152, 163, 189, 0.28)';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.font = '700 13px Cinzel, Georgia, serif';
    ctx.fillStyle = PALETTE.bone;
    ctx.fillText('REAPER CONTROLS', cx, cardY + 24);

    const controls = [
      ['A / D  or  ← / →', 'Move'],
      ['Space / Z / K', 'Jump & Wall-Jump'],
      ['J / X / Left Click', 'Scythe Slash & Down-Pogo'],
      ['Shift / C / L', 'Shadow Dash'],
      ['F / Q  (Hold)', 'Focus Heal  (33 Soul)'],
      ['E / U / Right Click', 'Soul Bolt  (33 Soul)'],
    ];

    const colW = 285;
    for (let i = 0; i < controls.length; i++) {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const rx = cardX + 34 + col * colW;
      const ry = cardY + 62 + row * 44;

      ctx.textAlign = 'left';
      ctx.font = '700 12px Inter, system-ui, sans-serif';
      ctx.fillStyle = PALETTE.soulCyan;
      ctx.fillText(controls[i][0], rx, ry);

      ctx.font = '400 12px Inter, system-ui, sans-serif';
      ctx.fillStyle = PALETTE.textLight;
      ctx.fillText(controls[i][1], rx, ry + 16);
    }

    ctx.textAlign = 'center';
    ctx.font = '500 12px Inter, system-ui, sans-serif';
    ctx.fillStyle = PALETTE.textMuted;
    ctx.fillText(
      'W / ↑ / Enter: Shrine & Lore   •   Esc / P: Pause   •   M: Mute Audio',
      cx,
      cardY + cardH - 22
    );

    drawButton(ctx, {
      id: 'start_run',
      x: cx - 170,
      y: 536,
      w: 340,
      h: 58,
      label: 'DESCEND INTO THE CRYPT',
      sublabel: 'Press Enter or Click to Begin',
      accent: PALETTE.soulCyan,
      onClick: (g) => {
        if (typeof g.setState === 'function') g.setState(STATE.PLAYING);
      },
    });

    ctx.restore();
  }

  function renderPausedOverlay(ctx, game) {
    const { CONFIG, PALETTE, STATE, Audio } = getRefs();
    const cx = CONFIG.WIDTH * 0.5;
    const modalW = 420;
    const modalH = 340;
    const mx = cx - modalW * 0.5;
    const my = (CONFIG.HEIGHT - modalH) * 0.5;
    const muted = Audio && typeof Audio.isMuted === 'function' ? Audio.isMuted() : false;

    ctx.save();
    ctx.fillStyle = 'rgba(5, 7, 13, 0.74)';
    ctx.fillRect(0, 0, CONFIG.WIDTH, CONFIG.HEIGHT);

    roundRectPath(ctx, mx, my, modalW, modalH, 12);
    ctx.fillStyle = 'rgba(11, 16, 28, 0.95)';
    ctx.fill();
    ctx.strokeStyle = PALETTE.soulCyan;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 32px Cinzel, Georgia, serif';
    ctx.fillStyle = PALETTE.textLight;
    ctx.fillText('PAUSED', cx, my + 48);

    drawButton(ctx, {
      id: 'resume',
      x: cx - 135,
      y: my + 90,
      w: 270,
      h: 48,
      label: 'RESUME',
      accent: PALETTE.soulCyan,
      onClick: (g) => g.setState(STATE.PLAYING),
    });

    drawButton(ctx, {
      id: 'restart_paused',
      x: cx - 135,
      y: my + 150,
      w: 270,
      h: 48,
      label: 'RESTART RUN',
      accent: PALETTE.boneShadow,
      onClick: (g) => g.restartGame(),
    });

    drawButton(ctx, {
      id: 'mute_paused',
      x: cx - 135,
      y: my + 210,
      w: 270,
      h: 48,
      label: muted ? 'AUDIO: MUTED' : 'AUDIO: ON',
      accent: muted ? PALETTE.crimson : PALETTE.wraithViolet,
      onClick: () => {
        if (Audio && typeof Audio.toggleMute === 'function') Audio.toggleMute();
      },
    });

    ctx.font = '500 11px Inter, system-ui, sans-serif';
    ctx.fillStyle = PALETTE.textMuted;
    ctx.fillText(
      'Move: A/D  •  Jump: Space  •  Slash/Pogo: J  •  Dash: Shift  •  Heal: F  •  Cast: E',
      cx,
      my + modalH - 30
    );
    ctx.restore();
  }

  function renderDeadOverlay(ctx, game) {
    const { CONFIG, PALETTE } = getRefs();
    const cx = CONFIG.WIDTH * 0.5;
    const cy = CONFIG.HEIGHT * 0.5;

    ctx.save();
    const vig = ctx.createRadialGradient(cx, cy, 80, cx, cy, 760);
    vig.addColorStop(0, 'rgba(20, 7, 12, 0.72)');
    vig.addColorStop(1, 'rgba(4, 4, 8, 0.94)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, CONFIG.WIDTH, CONFIG.HEIGHT);

    drawCrestEmblem(ctx, cx, 196, PALETTE.crimson, true);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 54px Cinzel, Georgia, serif';
    ctx.fillStyle = PALETTE.crimson;
    ctx.shadowColor = 'rgba(232, 74, 95, 0.55)';
    ctx.shadowBlur = 22;
    ctx.fillText('SHATTERED', cx, 268);
    ctx.shadowBlur = 0;

    ctx.font = '500 15px Inter, system-ui, sans-serif';
    ctx.fillStyle = PALETTE.textMuted;
    ctx.fillText('Your pale vessel fractured in the dark.', cx, 314);

    drawButton(ctx, {
      id: 'reawaken',
      x: cx - 165,
      y: 368,
      w: 330,
      h: 56,
      label: 'REAWAKEN AT SHRINE',
      sublabel: 'Press R or Enter',
      accent: PALETTE.soulCyan,
      onClick: (g) => {
        if (typeof g.reawakenAtShrine === 'function') {
          g.reawakenAtShrine();
        } else {
          g.restartGame();
        }
      },
    });

    drawButton(ctx, {
      id: 'restart_dead',
      x: cx - 165,
      y: 440,
      w: 330,
      h: 48,
      label: 'RESTART RUN',
      accent: PALETTE.crimson,
      onClick: (g) => g.restartGame(),
    });

    ctx.restore();
  }

  function renderVictoryOverlay(ctx, game) {
    const { CONFIG, PALETTE } = getRefs();
    const cx = CONFIG.WIDTH * 0.5;
    const stats = game.stats || {};
    const entStats = (game.entities && game.entities.stats) || {};
    const runTime = stats.runTime != null ? stats.runTime : game.runTime || 0;
    const enemiesReaped =
      stats.enemiesReaped != null ? stats.enemiesReaped : entStats.enemiesKilled || 0;
    const urnsShattered =
      stats.urnsShattered != null ? stats.urnsShattered : entStats.urnsBroken || 0;
    const hp = game.player ? game.player.hp : 0;
    const maxHp = game.player ? game.player.maxHp : 5;

    ctx.save();
    const vig = ctx.createRadialGradient(cx, 250, 70, cx, CONFIG.HEIGHT * 0.5, 760);
    vig.addColorStop(0, 'rgba(10, 20, 32, 0.72)');
    vig.addColorStop(1, 'rgba(4, 6, 12, 0.94)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, CONFIG.WIDTH, CONFIG.HEIGHT);

    drawCrestEmblem(ctx, cx, 146, PALETTE.soulCyan, false);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 48px Cinzel, Georgia, serif';
    ctx.fillStyle = PALETTE.bone;
    ctx.shadowColor = 'rgba(78, 242, 210, 0.55)';
    ctx.shadowBlur = 20;
    ctx.fillText('THE WARDEN REAPED', cx, 214);
    ctx.shadowBlur = 0;

    ctx.font = '500 15px Inter, system-ui, sans-serif';
    ctx.fillStyle = PALETTE.soulCyan;
    ctx.fillText('The Sanctum falls silent beneath your Pale Scythe.', cx, 254);

    // Run stats card
    const cardW = 460;
    const cardH = 178;
    const cardX = cx - cardW * 0.5;
    const cardY = 286;
    roundRectPath(ctx, cardX, cardY, cardW, cardH, 10);
    ctx.fillStyle = 'rgba(10, 15, 26, 0.9)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(78, 242, 210, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const rows = [
      ['Time Elapsed', formatTime(runTime)],
      ['Foes Reaped', String(enemiesReaped)],
      ['Soul Urns Shattered', String(urnsShattered)],
      ['Masks Remaining', hp + ' / ' + maxHp],
    ];

    for (let i = 0; i < rows.length; i++) {
      const ry = cardY + 34 + i * 36;
      ctx.textAlign = 'left';
      ctx.font = '500 14px Inter, system-ui, sans-serif';
      ctx.fillStyle = PALETTE.textMuted;
      ctx.fillText(rows[i][0], cardX + 34, ry);

      ctx.textAlign = 'right';
      ctx.font = '700 16px Cinzel, Georgia, serif';
      ctx.fillStyle = PALETTE.textLight;
      ctx.fillText(rows[i][1], cardX + cardW - 34, ry);
    }

    drawButton(ctx, {
      id: 'play_again',
      x: cx - 155,
      y: 496,
      w: 310,
      h: 56,
      label: 'PLAY AGAIN',
      sublabel: 'Press R or Enter',
      accent: PALETTE.soulCyan,
      onClick: (g) => g.restartGame(),
    });

    ctx.restore();
  }

  function renderSoulBar(ctx, game) {
    if (!game || !game.player || !ReaperGame.SOULS || !ReaperGame.SOUL_ORDER) return;
    const { CONFIG, PALETTE } = getRefs();
    const order = ReaperGame.SOUL_ORDER;
    const unlocked = game.player.unlockedSouls || ['reaper'];
    const activeId = game.player.activeSoul || 'reaper';
    const activeSoul = ReaperGame.SOULS[activeId] || ReaperGame.SOULS.reaper;

    const startX = 24;
    const y = CONFIG.HEIGHT - 54;
    ctx.save();
    ctx.font = '700 12px Inter, system-ui, sans-serif';
    ctx.fillStyle = activeSoul.color || PALETTE.soulCyan;
    ctx.textAlign = 'left';
    ctx.fillText(`${activeSoul.name.toUpperCase()} — ${activeSoul.desc}  ([Q] / [1-7])`, startX, y - 10);

    for (let i = 0; i < order.length; i++) {
      const id = order[i];
      const soul = ReaperGame.SOULS[id];
      const isUnlocked = unlocked.includes(id);
      const isActive = id === activeId;
      const sx = startX + i * 34;

      ctx.fillStyle = isActive ? 'rgba(78, 242, 210, 0.22)' : 'rgba(12, 16, 28, 0.78)';
      ctx.strokeStyle = isActive ? soul.color : isUnlocked ? 'rgba(255,255,255,0.35)' : 'rgba(255,255,255,0.12)';
      ctx.lineWidth = isActive ? 2 : 1;
      ctx.fillRect(sx, y, 28, 28);
      ctx.strokeRect(sx, y, 28, 28);

      ctx.font = '700 11px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = isUnlocked ? soul.color : 'rgba(255,255,255,0.25)';
      ctx.fillText(String(i + 1), sx + 14, y + 14);
    }
    ctx.restore();
  }

  function renderOverlay(ctx, game) {
    uiState.buttons = [];
    if (!game) return;
    const { STATE } = getRefs();

    if (game.state === STATE.TITLE) {
      renderTitleOverlay(ctx, game);
    } else if (game.state === STATE.PAUSED) {
      renderPausedOverlay(ctx, game);
    } else if (game.state === STATE.DEAD) {
      renderDeadOverlay(ctx, game);
    } else if (game.state === STATE.VICTORY) {
      renderVictoryOverlay(ctx, game);
    }
  }

  function handleClick(x, y, game) {
    if (!game || !uiState.buttons.length) return false;
    for (let i = 0; i < uiState.buttons.length; i++) {
      const b = uiState.buttons[i];
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
        if (typeof b.onClick === 'function') {
          b.onClick(game);
          return true;
        }
      }
    }
    return false;
  }

  ReaperGame.UI = {
    renderHUD,
    renderOverlay,
    renderSoulBar,
    handleClick,
  };
})(window);
