// Main game loop, rendering, camera, particles, HUD, and UI state management
(() => {
  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");

  // UI Elements
  const hudLives = document.getElementById("hud-lives");
  const hudRings = document.getElementById("hud-rings");
  const hudScore = document.getElementById("hud-score");
  const hudLevel = document.getElementById("hud-level");
  const toastEl = document.getElementById("toast");

  const overlays = {
    START: document.getElementById("overlay-start"),
    PAUSED: document.getElementById("overlay-pause"),
    GAMEOVER: document.getElementById("overlay-gameover"),
    VICTORY: document.getElementById("overlay-victory")
  };

  const btnPlay = document.getElementById("btn-play");
  const btnPause = document.getElementById("btn-pause");
  const btnMute = document.getElementById("btn-mute");
  const btnResume = document.getElementById("btn-resume");
  const btnRestartLevel = document.getElementById("btn-restart-level");
  const btnMenuPause = document.getElementById("btn-menu-pause");
  const btnRetry = document.getElementById("btn-retry");
  const btnMenuGameover = document.getElementById("btn-menu-gameover");
  const btnNextLevel = document.getElementById("btn-next-level");
  const btnMenuVictory = document.getElementById("btn-menu-victory");
  const lvlButtons = document.querySelectorAll(".lvl-btn");

  const MAX_LIVES = 3;
  let gameState = "START";
  let selectedLevelIndex = 0;
  let currentLevelIndex = 0;
  let level = null;
  let ball = null;
  let lives = MAX_LIVES;
  let score = 0;
  let checkpoint = { x: 0, y: 0, isBig: false };
  let respawnTimer = 0;
  let toastTimer = 0;
  let worldTime = 0;

  // Camera with look-ahead
  const camera = { x: 0, y: 0, lookAheadX: 0 };

  // Particles
  let particles = [];

  // Parallax clouds
  const clouds = Array.from({ length: 10 }, (_, i) => ({
    x: i * 260 + Math.random() * 80,
    y: 45 + (i % 3) * 52 + Math.random() * 20,
    scale: 0.75 + (i % 3) * 0.25,
    speed: 8 + (i % 4) * 4
  }));

  // Input state
  const input = { left: false, right: false, jump: false };

  function showToast(msg, duration = 2.0) {
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    toastTimer = duration;
  }

  function setOverlay(stateName) {
    Object.entries(overlays).forEach(([key, el]) => {
      el.classList.toggle("active", key === stateName);
    });
  }

  function updateHUD() {
    hudLives.innerHTML = "";
    for (let i = 0; i < MAX_LIVES; i++) {
      const dot = document.createElement("span");
      dot.className = "life-ball" + (i >= lives ? " lost" : "");
      hudLives.appendChild(dot);
    }

    if (level) {
      const collected = level.rings.filter((r) => r.collected).length;
      hudRings.textContent = `${collected} / ${level.rings.length}`;
      hudLevel.textContent = `${currentLevelIndex + 1} / ${LEVELS.length}`;
    } else {
      hudRings.textContent = "0 / 0";
      hudLevel.textContent = `1 / ${LEVELS.length}`;
    }
    hudScore.textContent = String(score).padStart(4, "0");
  }

  function spawnParticles(x, y, color, count = 18, speed = 220) {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = speed * (0.4 + Math.random() * 0.7);
      particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 40,
        radius: 3 + Math.random() * 4,
        color,
        life: 0.45 + Math.random() * 0.3,
        maxLife: 0.75
      });
    }
  }

  function loadLevel(idx, resetScore = false) {
    currentLevelIndex = idx;
    level = parseLevel(idx);
    if (resetScore) {
      score = 0;
      lives = MAX_LIVES;
    }
    checkpoint = { x: level.spawn.x, y: level.spawn.y, isBig: false };
    ball = Physics.createBall(checkpoint.x, checkpoint.y, false);
    respawnTimer = 0;
    particles = [];

    // Snap camera to spawn
    camera.lookAheadX = 0;
    camera.x = Math.max(0, Math.min(level.width - canvas.width, ball.x - canvas.width * 0.5));
    camera.y = Math.max(0, Math.min(level.height - canvas.height, ball.y - canvas.height * 0.5));

    updateHUD();
    showToast(`Level ${level.id}: ${level.name}`, 2.2);
  }

  function startGame(idx) {
    SoundFX.unlock();
    loadLevel(idx, true);
    gameState = "PLAYING";
    setOverlay(null);
  }

  function togglePause() {
    if (gameState === "PLAYING") {
      gameState = "PAUSED";
      setOverlay("PAUSED");
    } else if (gameState === "PAUSED") {
      gameState = "PLAYING";
      setOverlay(null);
    }
  }

  // Physics hooks
  const hooks = {
    onBounce(intensity) {
      SoundFX.playBounce(intensity);
    },
    onJump() {
      SoundFX.playJump();
    },
    onJumpPad() {
      SoundFX.playPad();
      spawnParticles(ball.x, ball.y + ball.radius, "#64dfdf", 10, 140);
    },
    onSpeedPad() {
      SoundFX.playPad();
      showToast("Speed Boost!", 1.2);
    },
    onRingCollect(ring) {
      SoundFX.playRing();
      score += 100;
      spawnParticles(ring.x, ring.y, "#ffd166", 12, 160);
      const remaining = level.rings.filter((r) => !r.collected).length;
      if (remaining === 0 && !level.exitGate.open) {
        level.exitGate.open = true;
        SoundFX.playGateOpen();
        showToast("All Rings Collected! Exit Gate Open!", 2.4);
      }
      updateHUD();
    },
    onCheckpoint(cp) {
      SoundFX.playCheckpoint();
      checkpoint = { x: cp.x, y: cp.y, isBig: ball.isBig };
      score += 50;
      spawnParticles(cp.x, cp.y, "#06d6a0", 14, 150);
      showToast("Checkpoint Saved!", 1.5);
      updateHUD();
    },
    onInflate() {
      SoundFX.playInflate();
      spawnParticles(ball.x, ball.y, "#ff9f1c", 14, 150);
      showToast("Big Ball! Floats in water", 1.8);
    },
    onDeflate() {
      SoundFX.playDeflate();
      spawnParticles(ball.x, ball.y, "#a8dadc", 12, 140);
      showToast("Normal Size! Fits 1-tile gaps", 1.8);
    },
    onHazardHit() {
      if (respawnTimer > 0) return;
      SoundFX.playPop();
      spawnParticles(ball.x, ball.y, "#e63946", 26, 260);
      lives -= 1;
      updateHUD();
      if (lives <= 0) {
        respawnTimer = 0.65;
      } else {
        respawnTimer = 0.75;
      }
    },
    onLevelComplete() {
      SoundFX.playLevelClear();
      score += 500 + lives * 100;
      updateHUD();
      gameState = "VICTORY";
      const isFinal = currentLevelIndex >= LEVELS.length - 1;
      document.getElementById("victory-title").textContent = isFinal
        ? "YOU BEAT BOUNCE!"
        : "LEVEL CLEAR!";
      document.getElementById("victory-stats").textContent = `Score: ${score}  •  Lives Left: ${lives}`;
      btnNextLevel.textContent = isFinal ? "Play Again from Level 1" : "Next Level";
      setOverlay("VICTORY");
    }
  };

  function update(dt) {
    worldTime += dt;

    if (toastTimer > 0) {
      toastTimer -= dt;
      if (toastTimer <= 0) {
        toastEl.classList.remove("show");
      }
    }

    // Update particles even during respawn pause
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.vy += 520 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) particles.splice(i, 1);
    }

    if (gameState !== "PLAYING") return;

    Physics.updateMovers(level, dt);

    if (respawnTimer > 0) {
      respawnTimer -= dt;
      if (respawnTimer <= 0) {
        if (lives <= 0) {
          SoundFX.playGameOver();
          gameState = "GAMEOVER";
          document.getElementById("gameover-stats").textContent = `Final Score: ${score}`;
          setOverlay("GAMEOVER");
          return;
        }
        ball = Physics.createBall(checkpoint.x, checkpoint.y, checkpoint.isBig);
        ball.invulnTimer = 0.9;
      }
      return;
    }

    Physics.stepBall(ball, level, input, dt, hooks);
    Physics.checkInteractions(ball, level, hooks);

    // Smooth camera with look-ahead
    const targetLookAhead = Math.max(-95, Math.min(95, ball.vx * 0.32));
    camera.lookAheadX += (targetLookAhead - camera.lookAheadX) * Math.min(1, dt * 4.5);

    const targetCamX = ball.x + camera.lookAheadX - canvas.width * 0.5;
    const targetCamY = ball.y - canvas.height * 0.52;

    const maxCamX = Math.max(0, level.width - canvas.width);
    const maxCamY = Math.max(0, level.height - canvas.height);

    const clampedX = Math.max(0, Math.min(maxCamX, targetCamX));
    const clampedY = Math.max(0, Math.min(maxCamY, targetCamY));

    camera.x += (clampedX - camera.x) * Math.min(1, dt * 7);
    camera.y += (clampedY - camera.y) * Math.min(1, dt * 7);
  }

  // --- Rendering ---
  function drawBackground() {
    const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
    grad.addColorStop(0, "#5eb8f5");
    grad.addColorStop(1, "#bfe5ff");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Parallax clouds
    ctx.fillStyle = "rgba(255, 255, 255, 0.78)";
    for (const cl of clouds) {
      const px = ((cl.x - camera.x * 0.25 + worldTime * cl.speed) % (canvas.width + 400)) - 200;
      const py = cl.y - camera.y * 0.1;
      const s = cl.scale;
      ctx.beginPath();
      ctx.arc(px, py, 24 * s, 0, Math.PI * 2);
      ctx.arc(px + 22 * s, py - 8 * s, 28 * s, 0, Math.PI * 2);
      ctx.arc(px + 48 * s, py, 22 * s, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawBrickTile(x, y) {
    ctx.fillStyle = "#c84b31";
    ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);

    // Brick highlight & shadow
    ctx.fillStyle = "#df6347";
    ctx.fillRect(x + 2, y + 2, TILE_SIZE - 4, 5);

    ctx.strokeStyle = "#5c1d12";
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 0.5, y + 0.5, TILE_SIZE - 1, TILE_SIZE - 1);

    // Subtle mortar lines
    ctx.strokeStyle = "rgba(92, 29, 18, 0.55)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x, y + TILE_SIZE * 0.5);
    ctx.lineTo(x + TILE_SIZE, y + TILE_SIZE * 0.5);
    ctx.moveTo(x + TILE_SIZE * 0.5, y);
    ctx.lineTo(x + TILE_SIZE * 0.5, y + TILE_SIZE * 0.5);
    ctx.moveTo(x + TILE_SIZE * 0.25, y + TILE_SIZE * 0.5);
    ctx.lineTo(x + TILE_SIZE * 0.25, y + TILE_SIZE);
    ctx.stroke();
  }

  function drawSpike(x, y, isCeiling) {
    const spikes = 2;
    const w = TILE_SIZE / spikes;
    ctx.fillStyle = "#2b303a";
    ctx.strokeStyle = "#111418";
    ctx.lineWidth = 1.5;

    for (let i = 0; i < spikes; i++) {
      const sx = x + i * w;
      ctx.beginPath();
      if (!isCeiling) {
        ctx.moveTo(sx + 2, y + TILE_SIZE);
        ctx.lineTo(sx + w * 0.5, y + 10);
        ctx.lineTo(sx + w - 2, y + TILE_SIZE);
      } else {
        ctx.moveTo(sx + 2, y);
        ctx.lineTo(sx + w * 0.5, y + TILE_SIZE - 10);
        ctx.lineTo(sx + w - 2, y);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  function drawJumpPad(x, y) {
    drawBrickTile(x, y);
    ctx.fillStyle = "#06d6a0";
    ctx.fillRect(x + 4, y, TILE_SIZE - 8, 8);
    ctx.strokeStyle = "#044e3b";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x + 4, y, TILE_SIZE - 8, 8);
  }

  function drawSpeedPad(x, y) {
    drawBrickTile(x, y);
    ctx.fillStyle = "#ffd166";
    ctx.fillRect(x + 2, y, TILE_SIZE - 4, 7);
    ctx.fillStyle = "#7a4d00";
    ctx.font = "bold 12px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(">>", x + TILE_SIZE / 2, y + 25);
  }

  function drawWater(x, y, r, c) {
    const isTop = r === 0 || level.grid[r - 1][c] !== "~";
    ctx.fillStyle = "rgba(33, 150, 243, 0.48)";
    ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
    if (isTop) {
      ctx.strokeStyle = "rgba(255, 255, 255, 0.75)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      const wave = Math.sin(worldTime * 4 + c) * 2.5;
      ctx.moveTo(x, y + 3 + wave);
      ctx.lineTo(x + TILE_SIZE, y + 3 - wave);
      ctx.stroke();
    }
  }

  function drawRing(ring) {
    ctx.save();
    ctx.translate(ring.x, ring.y);
    const pulse = ring.collected ? 1 : 1 + Math.sin(worldTime * 4 + ring.x) * 0.05;
    ctx.scale(pulse, pulse);

    ctx.lineWidth = 5;
    ctx.strokeStyle = ring.collected ? "#9aa5b1" : "#ffbe0b";
    ctx.beginPath();
    ctx.ellipse(0, 0, 10, 16, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.lineWidth = 2;
    ctx.strokeStyle = ring.collected ? "#616e7c" : "#8f5f00";
    ctx.beginPath();
    ctx.ellipse(0, 0, 12.5, 18.5, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function drawCheckpoint(cp) {
    ctx.save();
    ctx.translate(cp.x, cp.y);
    const bob = Math.sin(worldTime * 3 + cp.x) * 3;
    ctx.translate(0, bob);

    ctx.fillStyle = cp.active ? "#06d6a0" : "#ffd166";
    ctx.strokeStyle = cp.active ? "#054a39" : "#785300";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -16);
    ctx.lineTo(12, 0);
    ctx.lineTo(0, 16);
    ctx.lineTo(-12, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function drawPump(item, isInflator) {
    ctx.save();
    ctx.translate(item.x, item.y);
    ctx.fillStyle = isInflator ? "#ff9f1c" : "#4ea8de";
    ctx.strokeStyle = "#1d2639";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-14, -14, 28, 28, 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#fff";
    ctx.font = "bold 16px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(isInflator ? "+" : "−", 0, 1);
    ctx.restore();
  }

  function drawExitGate(gate) {
    const gx = gate.x - 18;
    const gy = gate.y - 36;
    const gw = 36;
    const gh = 56;

    // Archway frame
    ctx.fillStyle = gate.open ? "#06d6a0" : "#3a4052";
    ctx.strokeStyle = "#161922";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(gx, gy, gw, gh, [18, 18, 0, 0]);
    ctx.fill();
    ctx.stroke();

    // Checkered / striped inner pattern
    if (gate.open) {
      ctx.fillStyle = "rgba(255, 255, 255, 0.35)";
      for (let i = 0; i < 4; i++) {
        ctx.fillRect(gx + 6, gy + 14 + i * 10, gw - 12, 4);
      }
    } else {
      ctx.strokeStyle = "#e63946";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(gx + 8, gy + 14);
      ctx.lineTo(gx + gw - 8, gy + gh - 8);
      ctx.moveTo(gx + gw - 8, gy + 14);
      ctx.lineTo(gx + 8, gy + gh - 8);
      ctx.stroke();
    }
  }

  function drawMover(m) {
    ctx.save();
    ctx.translate(m.x, m.y);
    ctx.rotate(worldTime * 3.5);

    ctx.fillStyle = "#222630";
    ctx.strokeStyle = "#0b0d12";
    ctx.lineWidth = 2;

    // 8-point spider/spike star
    ctx.beginPath();
    const spikes = 8;
    for (let i = 0; i < spikes * 2; i++) {
      const r = i % 2 === 0 ? m.radius + 3 : m.radius - 5;
      const a = (Math.PI * i) / spikes;
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Glowing red eyes
    ctx.rotate(-worldTime * 3.5);
    ctx.fillStyle = "#ff4d5a";
    ctx.beginPath();
    ctx.arc(-4, -2, 2.5, 0, Math.PI * 2);
    ctx.arc(4, -2, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawBall() {
    if (!ball || respawnTimer > 0) return;
    if (ball.invulnTimer > 0 && Math.floor(worldTime * 16) % 2 === 0) return;

    ctx.save();
    ctx.translate(ball.x, ball.y);

    // Speed boost aura
    if (ball.speedBoostTimer > 0) {
      ctx.strokeStyle = "rgba(255, 209, 102, 0.7)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, ball.radius + 4, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Main red sphere gradient
    const grad = ctx.createRadialGradient(
      -ball.radius * 0.35,
      -ball.radius * 0.35,
      ball.radius * 0.12,
      0,
      0,
      ball.radius
    );
    grad.addColorStop(0, "#ff8b8b");
    grad.addColorStop(0.5, "#e62129");
    grad.addColorStop(1, "#8c0b10");

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, ball.radius, 0, Math.PI * 2);
    ctx.fill();

    // Dynamic rotation indicator (rolling seam)
    ctx.save();
    ctx.rotate(ball.angle);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.45)";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, ball.radius * 0.62, -0.5, 1.3);
    ctx.stroke();

    ctx.fillStyle = "rgba(255, 255, 255, 0.55)";
    ctx.beginPath();
    ctx.arc(ball.radius * 0.45, 0, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Glossy specular highlight
    ctx.fillStyle = "rgba(255, 255, 255, 0.45)";
    ctx.beginPath();
    ctx.ellipse(-ball.radius * 0.35, -ball.radius * 0.38, ball.radius * 0.28, ball.radius * 0.16, -0.5, 0, Math.PI * 2);
    ctx.fill();

    // Crisp dark outline
    ctx.strokeStyle = "#450406";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, ball.radius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }

  function render() {
    drawBackground();
    if (!level) return;

    ctx.save();
    ctx.translate(-Math.round(camera.x), -Math.round(camera.y));

    // Visible tile bounds
    const startCol = Math.max(0, Math.floor(camera.x / TILE_SIZE));
    const endCol = Math.min(level.cols - 1, Math.ceil((camera.x + canvas.width) / TILE_SIZE));
    const startRow = Math.max(0, Math.floor(camera.y / TILE_SIZE));
    const endRow = Math.min(level.rows - 1, Math.ceil((camera.y + canvas.height) / TILE_SIZE));

    for (let r = startRow; r <= endRow; r++) {
      for (let c = startCol; c <= endCol; c++) {
        const ch = level.grid[r][c];
        const x = c * TILE_SIZE;
        const y = r * TILE_SIZE;
        if (ch === "#") drawBrickTile(x, y);
        else if (ch === "^") drawSpike(x, y, false);
        else if (ch === "v") drawSpike(x, y, true);
        else if (ch === "J") drawJumpPad(x, y);
        else if (ch === ">") drawSpeedPad(x, y);
      }
    }

    drawExitGate(level.exitGate);
    for (const cp of level.checkpoints) drawCheckpoint(cp);
    for (const inf of level.inflators) drawPump(inf, true);
    for (const def of level.deflators) drawPump(def, false);
    for (const ring of level.rings) drawRing(ring);
    for (const m of level.movers) drawMover(m);

    drawBall();

    // Render water over ball for authentic translucent submersion
    for (let r = startRow; r <= endRow; r++) {
      for (let c = startCol; c <= endCol; c++) {
        if (level.grid[r][c] === "~") {
          drawWater(c * TILE_SIZE, r * TILE_SIZE, r, c);
        }
      }
    }

    // Particles
    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    ctx.restore();
  }

  // --- Event Listeners ---
  window.addEventListener("keydown", (e) => {
    SoundFX.unlock();
    if (e.code === "ArrowLeft" || e.code === "KeyA") input.left = true;
    if (e.code === "ArrowRight" || e.code === "KeyD") input.right = true;
    if (e.code === "ArrowUp" || e.code === "KeyW" || e.code === "Space") {
      input.jump = true;
      if (gameState === "PLAYING") e.preventDefault();
    }
    if (e.code === "KeyP" || e.code === "Escape") {
      togglePause();
    }
    if (e.code === "KeyM") {
      const m = SoundFX.toggleMute();
      btnMute.textContent = m ? "🔇" : "🔊";
    }
  });

  window.addEventListener("keyup", (e) => {
    if (e.code === "ArrowLeft" || e.code === "KeyA") input.left = false;
    if (e.code === "ArrowRight" || e.code === "KeyD") input.right = false;
    if (e.code === "ArrowUp" || e.code === "KeyW" || e.code === "Space") input.jump = false;
  });

  // Touch Controls
  function bindTouch(el, key) {
    const press = (e) => {
      e.preventDefault();
      SoundFX.unlock();
      input[key] = true;
      el.classList.add("pressed");
    };
    const release = (e) => {
      e.preventDefault();
      input[key] = false;
      el.classList.remove("pressed");
    };
    el.addEventListener("pointerdown", press);
    el.addEventListener("pointerup", release);
    el.addEventListener("pointerleave", release);
    el.addEventListener("pointercancel", release);
  }

  bindTouch(document.getElementById("touch-left"), "left");
  bindTouch(document.getElementById("touch-right"), "right");
  bindTouch(document.getElementById("touch-jump"), "jump");

  // Level Select Buttons
  lvlButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      selectedLevelIndex = Number(btn.dataset.level);
      lvlButtons.forEach((b) => b.classList.remove("selected"));
      btn.classList.add("selected");
      btnPlay.textContent = `PLAY LEVEL ${selectedLevelIndex + 1}`;
    });
  });
  lvlButtons[0].classList.add("selected");

  btnPlay.addEventListener("click", () => startGame(selectedLevelIndex));
  btnPause.addEventListener("click", togglePause);
  btnMute.addEventListener("click", () => {
    const m = SoundFX.toggleMute();
    btnMute.textContent = m ? "🔇" : "🔊";
  });
  btnResume.addEventListener("click", togglePause);
  btnRestartLevel.addEventListener("click", () => {
    loadLevel(currentLevelIndex, false);
    gameState = "PLAYING";
    setOverlay(null);
  });
  btnRetry.addEventListener("click", () => startGame(currentLevelIndex));
  btnNextLevel.addEventListener("click", () => {
    const nextIdx = currentLevelIndex >= LEVELS.length - 1 ? 0 : currentLevelIndex + 1;
    const resetAll = nextIdx === 0;
    loadLevel(nextIdx, resetAll);
    gameState = "PLAYING";
    setOverlay(null);
  });

  function goToMenu() {
    gameState = "START";
    setOverlay("START");
  }
  btnMenuPause.addEventListener("click", goToMenu);
  btnMenuGameover.addEventListener("click", goToMenu);
  btnMenuVictory.addEventListener("click", goToMenu);

  // Initialize preview background
  loadLevel(0, true);
  setOverlay("START");

  let lastTime = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;

    update(dt);
    render();
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();
