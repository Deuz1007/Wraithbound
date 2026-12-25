(function (global) {
  'use strict';

  const ReaperGame = (global.ReaperGame = global.ReaperGame || {});

  function bootstrap() {
    const CONFIG = ReaperGame.CONFIG;
    const STATE = ReaperGame.STATE;
    const PALETTE = ReaperGame.PALETTE;

    const canvas = document.getElementById('game-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    canvas.width = CONFIG.WIDTH;
    canvas.height = CONFIG.HEIGHT;

    const Audio = ReaperGame.Audio || null;
    const Level = ReaperGame.Level || null;
    const World = ReaperGame.World || null;
    const Player = ReaperGame.Player || null;
    const Enemies = ReaperGame.Enemies || null;
    const UI = ReaperGame.UI || null;

    let audioUnlocked = false;
    function unlockAudio(startAmbienceToo) {
      if (Audio && typeof Audio.init === 'function') {
        Audio.init();
        audioUnlocked = true;
        if (startAmbienceToo && typeof Audio.startAmbience === 'function') {
          Audio.startAmbience();
        }
      }
    }

    const keysHeld = new Set();
    const edgeInput = {
      jumpPressed: false,
      jumpReleased: false,
      dashPressed: false,
      attackPressed: false,
      castPressed: false,
      interactPressed: false,
    };

    function clearEdgeInput() {
      edgeInput.jumpPressed = false;
      edgeInput.jumpReleased = false;
      edgeInput.dashPressed = false;
      edgeInput.attackPressed = false;
      edgeInput.castPressed = false;
      edgeInput.interactPressed = false;
    }

    function clearAllInput() {
      keysHeld.clear();
      clearEdgeInput();
    }

    function hasAnyKey(codes) {
      for (let i = 0; i < codes.length; i++) {
        if (keysHeld.has(codes[i])) return true;
      }
      return false;
    }

    const LEFT_KEYS = ['ArrowLeft', 'KeyA'];
    const RIGHT_KEYS = ['ArrowRight', 'KeyD'];
    const UP_KEYS = ['ArrowUp', 'KeyW'];
    const DOWN_KEYS = ['ArrowDown', 'KeyS'];
    const JUMP_KEYS = ['Space', 'KeyZ', 'KeyK'];
    const DASH_KEYS = ['ShiftLeft', 'ShiftRight', 'KeyL', 'KeyC'];
    const ATTACK_KEYS = ['KeyJ', 'KeyX'];
    const CAST_KEYS = ['KeyE', 'KeyU'];
    const HEAL_KEYS = ['KeyF'];
    const INTERACT_KEYS = ['KeyW', 'ArrowUp', 'Enter', 'KeyR'];
    const PAUSE_KEYS = ['Escape', 'KeyP'];

    const PREVENT_DEFAULT_KEYS = new Set([
      'Space',
      'ArrowUp',
      'ArrowDown',
      'ArrowLeft',
      'ArrowRight',
    ]);

    function createEmptyCamera() {
      return {
        x: 0,
        y: 0,
        width: CONFIG.WIDTH,
        height: CONFIG.HEIGHT,
        shakeX: 0,
        shakeY: 0,
      };
    }

    function syncCameraFromWorld(game) {
      if (game.world && game.world.camera) {
        const wc = game.world.camera;
        if (wc.width === undefined) wc.width = CONFIG.WIDTH;
        if (wc.height === undefined) wc.height = CONFIG.HEIGHT;
        if (wc.shakeX === undefined) wc.shakeX = 0;
        if (wc.shakeY === undefined) wc.shakeY = 0;
        game.camera = wc;
      }
    }

    const game = {
      state: STATE.TITLE,
      time: 0,
      runTime: 0,
      level: null,
      world: null,
      player: null,
      entities: null,
      camera: createEmptyCamera(),
      activePrompt: null,
      loreText: null,
      stats: {
        runTime: 0,
        enemiesReaped: 0,
        urnsShattered: 0,
      },
      setState: function (newState) {
        if (!newState || game.state === newState) return;
        game.state = newState;
        clearEdgeInput();
        if (newState === STATE.PLAYING && audioUnlocked) {
          unlockAudio(true);
        }
      },
      restartGame: function () {
        game.levelIndex = 1;
        initWorldEntities();
        game.runTime = 0;
        game.activePrompt = null;
        game.loreText = null;
        game.stats = {
          runTime: 0,
          enemiesReaped: 0,
          urnsShattered: 0,
        };
        clearEdgeInput();
        game.state = STATE.PLAYING;
        unlockAudio(true);
      },
      reawakenAtShrine: function () {
        if (!game.player || !game.level) {
          game.restartGame();
          return;
        }
        const shrinePos = {
          x:
            typeof game.player.shrineX === 'number'
              ? game.player.shrineX
              : game.level.playerSpawn
                ? game.level.playerSpawn.x
                : 120,
          y:
            typeof game.player.shrineY === 'number'
              ? game.player.shrineY
              : game.level.playerSpawn
                ? game.level.playerSpawn.y
                : 300,
        };

        if (Player && typeof Player.respawnAtShrine === 'function') {
          Player.respawnAtShrine(game.player, shrinePos);
        } else {
          game.player.x = shrinePos.x;
          game.player.y = shrinePos.y;
          game.player.vx = 0;
          game.player.vy = 0;
          game.player.hp = game.player.maxHp;
          game.player.soul = Math.max(game.player.soul || 0, 33);
          game.player.alive = true;
        }

        if (!game.level.bossDefeated) {
          game.level.bossGateLocked = false;
          if (game.entities && game.entities.boss && game.level.bossSpawn) {
            const boss = game.entities.boss;
            boss.hp = boss.maxHp;
            boss.active = false;
            boss.activated = false;
            boss.x = game.level.bossSpawn.x;
            boss.y = game.level.bossSpawn.y;
            boss.vx = 0;
            boss.vy = 0;
            if ('phase' in boss) boss.phase = 1;
            if ('stateTimer' in boss) boss.stateTimer = 0;
          }
        }
        if (game.entities && game.level.boss2Spawn && !game.level.boss2Defeated) {
          game.level.boss2GateLocked = false;
          game.entities.boss2 = Enemies.createBoss2(game.level.boss2Spawn, game.level);
        }
        if (game.entities && Array.isArray(game.entities.projectiles)) {
          game.entities.projectiles.length = 0;
        }

        game.activePrompt = null;
        game.loreText = null;
        clearEdgeInput();
        game.state = STATE.PLAYING;
        if (Audio && typeof Audio.playShrine === 'function') {
          Audio.playShrine();
        }
      },
      saveProgress: function () {
        try {
          if (!game.player) return;
          const data = {
            unlockedSouls: game.player.unlockedSouls || ['reaper'],
            activeSoul: game.player.activeSoul || 'reaper',
            bossDefeated: Boolean(game.level && game.level.bossDefeated),
            boss2Defeated: Boolean(game.level && game.level.boss2Defeated),
          };
          localStorage.setItem('wraithbound_save_v1', JSON.stringify(data));
        } catch (e) {}
      },
      loadProgress: function () {
        try {
          const raw = localStorage.getItem('wraithbound_save_v1');
          if (!raw) return;
          const data = JSON.parse(raw);
          if (game.player && Array.isArray(data.unlockedSouls)) {
            game.player.unlockedSouls = data.unlockedSouls;
            if (data.activeSoul && data.unlockedSouls.includes(data.activeSoul)) {
              game.player.activeSoul = data.activeSoul;
            }
          }
          if (game.level) {
            if (data.bossDefeated) game.level.bossDefeated = true;
            if (data.boss2Defeated) game.level.boss2Defeated = true;
          }
        } catch (e) {}
      },
      unlockSoul: function (soulId) {
        if (!game.player || !ReaperGame.SOULS || !ReaperGame.SOULS[soulId]) return;
        if (!Array.isArray(game.player.unlockedSouls)) {
          game.player.unlockedSouls = ['reaper'];
        }
        if (!game.player.unlockedSouls.includes(soulId)) {
          game.player.unlockedSouls.push(soulId);
          game.player.activeSoul = soulId;
          const mem = ReaperGame.MEMORIES && ReaperGame.MEMORIES[soulId];
          if (mem) {
            game.loreText = { title: mem.title, text: mem.text };
          }
          game.saveProgress();
        }
      },
      cycleSoul: function () {
        if (!game.player || !Array.isArray(game.player.unlockedSouls) || game.player.unlockedSouls.length <= 1) return;
        const list = game.player.unlockedSouls;
        const idx = list.indexOf(game.player.activeSoul);
        game.player.activeSoul = list[(idx + 1) % list.length];
        game.saveProgress();
      },
      advanceToNextLevel: function () {
        const totalLevels = Level && Level.TOTAL_LEVELS ? Level.TOTAL_LEVELS : 2;
        if ((game.levelIndex || 1) < totalLevels) {
          game.levelIndex = (game.levelIndex || 1) + 1;
          initWorldEntities();
          game.activePrompt = null;
          game.loreText = {
            title: 'MAP 2: THE ABYSSAL SPIRE',
            text: 'The Warden has fallen. Now the real trial begins.',
          };
          clearEdgeInput();
          game.state = STATE.PLAYING;
          if (Audio && typeof Audio.playShrine === 'function') {
            Audio.playShrine();
          }
        } else {
          game.setState(STATE.VICTORY);
        }
      },
    };

    function initWorldEntities() {
      game.level =
        Level && typeof Level.createLevel === 'function'
          ? Level.createLevel(game.levelIndex || 1)
          : null;
      game.world =
        World && typeof World.createWorld === 'function' && game.level
          ? World.createWorld(game.level)
          : null;

      const spawnX =
        game.level && game.level.playerSpawn ? game.level.playerSpawn.x : 120;
      const spawnY =
        game.level && game.level.playerSpawn ? game.level.playerSpawn.y : 360;

      game.player =
        Player && typeof Player.createPlayer === 'function'
          ? Player.createPlayer(spawnX, spawnY)
          : null;
      game.entities =
        Enemies && typeof Enemies.createEntities === 'function' && game.level
          ? Enemies.createEntities(game.level)
          : { enemies: [], projectiles: [], urns: [], boss: null };

      game.camera = createEmptyCamera();
      syncCameraFromWorld(game);
    }

    initWorldEntities();

    function handleInteractables(interactPressed) {
      if (!game.player || !game.level) return;

      const p = game.player;
      const px = p.x + (p.w || 26) * 0.5;
      const py = p.y + (p.h || 46) * 0.5;

      let prompt = null;
      let nearAnyTablet = false;

      if (Array.isArray(game.level.shrines)) {
        for (let i = 0; i < game.level.shrines.length; i++) {
          const shrine = game.level.shrines[i];
          const dx = px - shrine.x;
          const dy = py - (shrine.y - 20);
          if (dx * dx + dy * dy <= 76 * 76) {
            prompt = shrine.activated
              ? '[W / Enter] Rest at ' + (shrine.name || 'Soul Shrine')
              : '[W / Enter] Attune ' + (shrine.name || 'Soul Shrine');

            if (interactPressed) {
              shrine.activated = true;
              p.shrineX = p.onGround ? p.x : shrine.x - (p.w || 26) * 0.5;
              p.shrineY = p.onGround ? p.y : shrine.y - (p.h || 46);
              p.hp = p.maxHp;
              p.soul = Math.max(p.soul || 0, Math.floor((p.maxSoul || 100) * 0.5));
              if (Audio && typeof Audio.playShrine === 'function') {
                Audio.playShrine();
              }
              if (World && typeof World.spawnParticles === 'function') {
                World.spawnParticles(shrine.x, shrine.y - 26, {
                  count: 24,
                  color: PALETTE.soulCyan,
                  speed: 170,
                  life: 0.75,
                  size: 3.5,
                  gravity: -120,
                });
              }
            }
            break;
          }
        }
      }

      if (Array.isArray(game.level.loreTablets)) {
        for (let i = 0; i < game.level.loreTablets.length; i++) {
          const tablet = game.level.loreTablets[i];
          const dx = px - tablet.x;
          const dy = py - (tablet.y - 20);
          const distSq = dx * dx + dy * dy;
          if (distSq <= 96 * 96) {
            nearAnyTablet = true;
          }
          if (!prompt && distSq <= 76 * 76) {
            prompt = game.loreText
              ? '[W / Enter] Dismiss Lore'
              : '[W / Enter] Read: ' + (tablet.title || 'Stone Tablet');

            if (interactPressed) {
              game.loreText = game.loreText
                ? null
                : (tablet.title ? tablet.title + ' — ' : '') + (tablet.text || '');
            }
          }
        }
      }

      if (!nearAnyTablet && game.loreText) {
        game.loreText = null;
      }

      game.activePrompt = prompt;
    }

    function updateStats() {
      game.stats.runTime = game.runTime;
      if (!game.entities) return;

      let enemiesReaped = 0;
      if (Array.isArray(game.entities.enemies)) {
        for (let i = 0; i < game.entities.enemies.length; i++) {
          if (game.entities.enemies[i] && game.entities.enemies[i].alive === false) {
            enemiesReaped++;
          }
        }
      }
      if (game.level && game.level.bossDefeated) {
        enemiesReaped++;
      }

      let urnsShattered = 0;
      if (Array.isArray(game.entities.urns)) {
        for (let i = 0; i < game.entities.urns.length; i++) {
          if (game.entities.urns[i] && game.entities.urns[i].broken) {
            urnsShattered++;
          }
        }
      }

      game.stats.enemiesReaped = enemiesReaped;
      game.stats.urnsShattered = urnsShattered;
    }

    function buildTickInput() {
      const tickInput = {
        left: hasAnyKey(LEFT_KEYS),
        right: hasAnyKey(RIGHT_KEYS),
        up: hasAnyKey(UP_KEYS),
        down: hasAnyKey(DOWN_KEYS),
        jumpHeld: hasAnyKey(JUMP_KEYS),
        jumpPressed: edgeInput.jumpPressed,
        jumpReleased: edgeInput.jumpReleased,
        dashPressed: edgeInput.dashPressed,
        attackPressed: edgeInput.attackPressed,
        castPressed: edgeInput.castPressed,
        healHeld: hasAnyKey(HEAL_KEYS),
        interactPressed: edgeInput.interactPressed,
      };
      clearEdgeInput();
      return tickInput;
    }

    function fixedStep(dt) {
      game.time += dt;

      if (game.state === STATE.TITLE) {
        if (World && typeof World.update === 'function') {
          World.update(dt, game);
        }
        syncCameraFromWorld(game);
        clearEdgeInput();
        return;
      }

      if (game.state === STATE.PAUSED) {
        clearEdgeInput();
        return;
      }

      if (game.state === STATE.PLAYING) {
        game.runTime += dt;
        const tickInput = buildTickInput();

        const inHitstop = Boolean(game.world && game.world.hitstopTimer > 0);
        if (!inHitstop) {
          handleInteractables(tickInput.interactPressed);
          if (Player && typeof Player.update === 'function' && game.player) {
            Player.update(dt, tickInput, game);
          }
          if (Enemies && typeof Enemies.update === 'function') {
            Enemies.update(dt, game);
          }
        }

        if (World && typeof World.update === 'function') {
          World.update(dt, game);
        }
        if (World && typeof World.updateCamera === 'function') {
          World.updateCamera(dt, game.player, game.level, game.camera);
        }
        syncCameraFromWorld(game);
        updateStats();
        return;
      }

      // DEAD or VICTORY: keep particles/camera/ambient VFX flowing smoothly
      clearEdgeInput();
      if (World && typeof World.update === 'function') {
        World.update(dt, game);
      }
      if (World && typeof World.updateCamera === 'function') {
        World.updateCamera(dt, game.player, game.level, game.camera);
      }
      syncCameraFromWorld(game);
      updateStats();
    }

    function render() {
      ctx.fillStyle = PALETTE.bgDeep;
      ctx.fillRect(0, 0, CONFIG.WIDTH, CONFIG.HEIGHT);

      if (World && typeof World.renderBackground === 'function') {
        World.renderBackground(ctx, game.camera, game.level, game.time);
      }
      if (World && typeof World.renderTiles === 'function') {
        World.renderTiles(ctx, game.camera, game.level, game.time);
      }
      if (Enemies && typeof Enemies.render === 'function') {
        Enemies.render(ctx, game.camera, game.time, game.entities);
      }
      if (Player && typeof Player.render === 'function') {
        Player.render(ctx, game.camera, game.time, game.player);
      }
      if (World && typeof World.renderForeground === 'function') {
        World.renderForeground(ctx, game.camera, game.level, game.time);
      }

      if (game.state !== STATE.TITLE && UI && typeof UI.renderHUD === 'function') {
        UI.renderHUD(ctx, game);
        if (typeof UI.renderSoulBar === 'function') {
          UI.renderSoulBar(ctx, game);
        }
      }
      if (UI && typeof UI.renderOverlay === 'function') {
        UI.renderOverlay(ctx, game);
      }
    }

    // Keyboard bindings
    global.addEventListener('keydown', (e) => {
      if (PREVENT_DEFAULT_KEYS.has(e.code)) {
        e.preventDefault();
      }
      unlockAudio(game.state === STATE.PLAYING);

      if (e.repeat) return;
      keysHeld.add(e.code);

      if (e.code === 'KeyM') {
        if (Audio && typeof Audio.toggleMute === 'function') {
          Audio.toggleMute();
        }
        return;
      }

      if (PAUSE_KEYS.includes(e.code)) {
        if (game.state === STATE.PLAYING) {
          game.setState(STATE.PAUSED);
        } else if (game.state === STATE.PAUSED) {
          game.setState(STATE.PLAYING);
        }
        return;
      }

      if (game.state === STATE.TITLE) {
        if (e.code === 'Enter' || e.code === 'Space') {
          game.setState(STATE.PLAYING);
          unlockAudio(true);
        }
        return;
      }

      if (game.state === STATE.DEAD) {
        if (e.code === 'KeyR' || e.code === 'Enter') {
          game.reawakenAtShrine();
        }
        return;
      }

      if (game.state === STATE.VICTORY) {
        if (e.code === 'KeyR' || e.code === 'Enter') {
          game.restartGame();
        }
        return;
      }

      if (game.state !== STATE.PLAYING) return;

      if (JUMP_KEYS.includes(e.code)) edgeInput.jumpPressed = true;
      if (DASH_KEYS.includes(e.code)) edgeInput.dashPressed = true;
      if (ATTACK_KEYS.includes(e.code)) edgeInput.attackPressed = true;
      if (CAST_KEYS.includes(e.code)) edgeInput.castPressed = true;
      if (INTERACT_KEYS.includes(e.code)) edgeInput.interactPressed = true;
      if (e.code === 'KeyQ') {
        game.cycleSoul();
      }
      if (e.code && e.code.startsWith('Digit')) {
        const idx = parseInt(e.code.replace('Digit', ''), 10) - 1;
        const order = ReaperGame.SOUL_ORDER || [];
        const soulId = order[idx];
        if (soulId && game.player && Array.isArray(game.player.unlockedSouls) && game.player.unlockedSouls.includes(soulId)) {
          game.player.activeSoul = soulId;
          game.saveProgress();
        }
      }
    });

    global.addEventListener('keyup', (e) => {
      keysHeld.delete(e.code);
      if (game.state === STATE.PLAYING && JUMP_KEYS.includes(e.code)) {
        edgeInput.jumpReleased = true;
      }
    });

    global.addEventListener('blur', clearAllInput);

    // Mouse bindings
    canvas.addEventListener('contextmenu', (e) => {
      e.preventDefault();
    });

    canvas.addEventListener('mousedown', (e) => {
      canvas.focus();
      unlockAudio(game.state === STATE.PLAYING);

      if (e.button === 0 && game.state !== STATE.PLAYING) {
        if (UI && typeof UI.handleClick === 'function') {
          const rect = canvas.getBoundingClientRect();
          const x = ((e.clientX - rect.left) * canvas.width) / rect.width;
          const y = ((e.clientY - rect.top) * canvas.height) / rect.height;
          UI.handleClick(x, y, game);
        }
        return;
      }

      if (game.state !== STATE.PLAYING) return;

      if (e.button === 0) {
        edgeInput.attackPressed = true;
      } else if (e.button === 2) {
        edgeInput.castPressed = true;
      }
    });

    // Fixed-timestep accumulator loop
    let lastTimestamp = performance.now();
    let accumulator = 0;

    function frame(now) {
      const rawDt = (now - lastTimestamp) / 1000;
      lastTimestamp = now;
      const frameDt = Math.min(Math.max(rawDt, 0), CONFIG.MAX_FRAME_DT);

      accumulator += frameDt;
      while (accumulator >= CONFIG.FIXED_DT) {
        fixedStep(CONFIG.FIXED_DT);
        accumulator -= CONFIG.FIXED_DT;
      }

      render();
      global.requestAnimationFrame(frame);
    }

    global.requestAnimationFrame(frame);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap);
  } else {
    bootstrap();
  }
})(window);
