// 2D Circle-vs-Tile physics, bounce restitution, water buoyancy, and entity interactions
const Physics = (() => {
  const NORMAL_RADIUS = 15;
  const BIG_RADIUS = 23;
  const GRAVITY = 1180;
  const RESTITUTION = 0.26; // 26% bounce on normal landing
  const MAX_SPEED = 290;
  const BOOST_MULT = 1.6;
  const GROUND_ACCEL = 1550;
  const AIR_ACCEL = 1050;
  const GROUND_FRICTION = 1150;
  const AIR_DRAG = 180;

  function createBall(spawnX, spawnY, isBig = false) {
    return {
      x: spawnX,
      y: spawnY,
      vx: 0,
      vy: 0,
      radius: isBig ? BIG_RADIUS : NORMAL_RADIUS,
      isBig,
      angle: 0,
      grounded: false,
      inWater: false,
      speedBoostTimer: 0,
      invulnTimer: 0
    };
  }

  function isSolidTile(ch) {
    return ch === "#" || ch === "J" || ch === ">";
  }

  function getTileAt(level, col, row) {
    if (row < 0 || row >= level.rows || col < 0 || col >= level.cols) {
      return "#";
    }
    return level.grid[row][col];
  }

  function updateMovers(level, dt) {
    for (const m of level.movers) {
      m.phase += (m.speed / Math.max(1, m.rangePx)) * dt;
      const offset = Math.sin(m.phase) * m.rangePx;
      if (m.axis === "x") {
        m.x = m.baseX + offset;
        m.y = m.baseY;
      } else {
        m.x = m.baseX;
        m.y = m.baseY + offset;
      }
    }
  }

  function stepBall(ball, level, input, dt, hooks) {
    if (ball.speedBoostTimer > 0) {
      ball.speedBoostTimer = Math.max(0, ball.speedBoostTimer - dt);
    }
    if (ball.invulnTimer > 0) {
      ball.invulnTimer = Math.max(0, ball.invulnTimer - dt);
    }

    // Check if ball center is in water
    const centerCol = Math.floor(ball.x / TILE_SIZE);
    const centerRow = Math.floor(ball.y / TILE_SIZE);
    const wasInWater = ball.inWater;
    ball.inWater = getTileAt(level, centerCol, centerRow) === "~";

    // Horizontal movement
    const maxSpd = MAX_SPEED * (ball.speedBoostTimer > 0 ? BOOST_MULT : 1);
    const accel = ball.grounded ? GROUND_ACCEL : AIR_ACCEL;
    const moveDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);

    if (moveDir !== 0) {
      ball.vx += moveDir * accel * dt;
      if (Math.abs(ball.vx) > maxSpd) {
        ball.vx = Math.sign(ball.vx) * maxSpd;
      }
    } else {
      const decel = (ball.grounded ? GROUND_FRICTION : AIR_DRAG) * dt;
      if (Math.abs(ball.vx) <= decel) {
        ball.vx = 0;
      } else {
        ball.vx -= Math.sign(ball.vx) * decel;
      }
    }

    // Vertical forces: normal gravity vs water buoyancy
    if (ball.inWater) {
      // Water drag
      ball.vx *= Math.pow(0.86, dt * 60 * 0.15);
      ball.vy *= Math.pow(0.88, dt * 60 * 0.15);

      if (ball.isBig) {
        // Big ball floats upward in water
        ball.vy -= 1780 * dt;
        if (ball.vy < -260) ball.vy = -260;
      } else {
        // Normal ball sinks in water
        ball.vy += GRAVITY * 0.42 * dt;
        if (ball.vy > 260) ball.vy = 260;
      }

      if (input.jump && !wasInWater) {
        ball.vy = ball.isBig ? -460 : -300;
      } else if (input.jump && ball.grounded) {
        ball.vy = ball.isBig ? -480 : -340;
        hooks.onJump();
      }
    } else {
      ball.vy += GRAVITY * dt;
      if (ball.vy > 900) ball.vy = 900;
    }

    // Sub-step movement to prevent tunneling
    const steps = Math.max(1, Math.ceil((Math.hypot(ball.vx, ball.vy) * dt) / 8));
    const subDt = dt / steps;
    ball.grounded = false;

    for (let s = 0; s < steps; s++) {
      ball.x += ball.vx * subDt;
      ball.y += ball.vy * subDt;
      resolveTileCollisions(ball, level, input, hooks);
    }

    // Continuous jump when holding jump on ground
    if (ball.grounded && input.jump && !ball.inWater) {
      ball.vy = ball.isBig ? -580 : -510;
      ball.grounded = false;
      hooks.onJump();
    }

    // Update rolling rotation
    ball.angle += (ball.vx * dt) / ball.radius;
  }

  function resolveTileCollisions(ball, level, input, hooks) {
    const minCol = Math.max(0, Math.floor((ball.x - ball.radius) / TILE_SIZE) - 1);
    const maxCol = Math.min(level.cols - 1, Math.floor((ball.x + ball.radius) / TILE_SIZE) + 1);
    const minRow = Math.max(0, Math.floor((ball.y - ball.radius) / TILE_SIZE) - 1);
    const maxRow = Math.min(level.rows - 1, Math.floor((ball.y + ball.radius) / TILE_SIZE) + 1);

    for (let r = minRow; r <= maxRow; r++) {
      for (let c = minCol; c <= maxCol; c++) {
        const ch = level.grid[r][c];
        if (!isSolidTile(ch)) continue;

        const rx = c * TILE_SIZE;
        const ry = r * TILE_SIZE;
        const closestX = Math.max(rx, Math.min(ball.x, rx + TILE_SIZE));
        const closestY = Math.max(ry, Math.min(ball.y, ry + TILE_SIZE));

        const dx = ball.x - closestX;
        const dy = ball.y - closestY;
        const distSq = dx * dx + dy * dy;

        if (distSq < ball.radius * ball.radius) {
          const dist = Math.sqrt(distSq);
          let nx = 0;
          let ny = 0;
          let overlap = 0;

          if (dist > 0.0001) {
            nx = dx / dist;
            ny = dy / dist;
            overlap = ball.radius - dist;
          } else {
            // Center inside tile fallback
            nx = 0;
            ny = -1;
            overlap = ball.radius;
          }

          ball.x += nx * overlap;
          ball.y += ny * overlap;

          const vn = ball.vx * nx + ball.vy * ny;
          if (vn < 0) {
            // Landing on top of a tile
            if (ny < -0.55) {
              if (ch === "J") {
                ball.vy = -790;
                ball.grounded = false;
                hooks.onJumpPad();
                continue;
              }
              if (ch === ">") {
                ball.speedBoostTimer = 3.0;
                hooks.onSpeedPad();
              }

              const impactSpeed = -vn;
              if (input.jump && !ball.inWater) {
                ball.vy = ball.isBig ? -580 : -510;
                ball.grounded = false;
                hooks.onJump();
              } else if (impactSpeed > 115 && !ball.inWater) {
                ball.vy = -vn * RESTITUTION;
                hooks.onBounce(Math.min(1, impactSpeed / 550));
              } else {
                ball.vy = 0;
                ball.grounded = true;
              }
            } else {
              // Wall or ceiling bounce
              ball.vx -= (1 + 0.15) * vn * nx;
              ball.vy -= (1 + 0.15) * vn * ny;
            }
          } else if (ny < -0.55) {
            ball.grounded = true;
          }
        }
      }
    }
  }

  function checkInteractions(ball, level, hooks) {
    // 1. Golden Rings
    for (const ring of level.rings) {
      if (ring.collected) continue;
      const dist = Math.hypot(ball.x - ring.x, ball.y - ring.y);
      if (dist < ball.radius + 14) {
        ring.collected = true;
        hooks.onRingCollect(ring);
      }
    }

    // 2. Checkpoints
    for (const cp of level.checkpoints) {
      if (cp.active) continue;
      const dist = Math.hypot(ball.x - cp.x, ball.y - cp.y);
      if (dist < ball.radius + 16) {
        cp.active = true;
        hooks.onCheckpoint(cp);
      }
    }

    // 3. Inflators
    for (const inf of level.inflators) {
      const dist = Math.hypot(ball.x - inf.x, ball.y - inf.y);
      if (dist < ball.radius + 16 && !ball.isBig) {
        ball.isBig = true;
        ball.radius = BIG_RADIUS;
        if (ball.grounded) {
          ball.y -= BIG_RADIUS - NORMAL_RADIUS;
        }
        hooks.onInflate();
      }
    }

    // 4. Deflators
    for (const def of level.deflators) {
      const dist = Math.hypot(ball.x - def.x, ball.y - def.y);
      if (dist < ball.radius + 16 && ball.isBig) {
        ball.isBig = false;
        ball.radius = NORMAL_RADIUS;
        hooks.onDeflate();
      }
    }

    // 5. Exit Gate
    if (level.exitGate.open) {
      const dist = Math.hypot(ball.x - level.exitGate.x, ball.y - level.exitGate.y);
      if (dist < ball.radius + 20) {
        hooks.onLevelComplete();
        return;
      }
    }

    // 6. Hazards (Spikes & Moving Spiders)
    if (ball.invulnTimer > 0) return;

    const minCol = Math.max(0, Math.floor((ball.x - ball.radius) / TILE_SIZE));
    const maxCol = Math.min(level.cols - 1, Math.floor((ball.x + ball.radius) / TILE_SIZE));
    const minRow = Math.max(0, Math.floor((ball.y - ball.radius) / TILE_SIZE));
    const maxRow = Math.min(level.rows - 1, Math.floor((ball.y + ball.radius) / TILE_SIZE));

    for (let r = minRow; r <= maxRow; r++) {
      for (let c = minCol; c <= maxCol; c++) {
        const ch = level.grid[r][c];
        if (ch !== "^" && ch !== "v") continue;

        const rx = c * TILE_SIZE + 6;
        const rw = TILE_SIZE - 12;
        const ry = ch === "^" ? r * TILE_SIZE + 14 : r * TILE_SIZE + 2;
        const rh = TILE_SIZE - 16;

        const closestX = Math.max(rx, Math.min(ball.x, rx + rw));
        const closestY = Math.max(ry, Math.min(ball.y, ry + rh));
        const dist = Math.hypot(ball.x - closestX, ball.y - closestY);
        if (dist < ball.radius - 2) {
          hooks.onHazardHit();
          return;
        }
      }
    }

    for (const m of level.movers) {
      const dist = Math.hypot(ball.x - m.x, ball.y - m.y);
      if (dist < ball.radius + m.radius - 3) {
        hooks.onHazardHit();
        return;
      }
    }
  }

  return {
    NORMAL_RADIUS,
    BIG_RADIUS,
    createBall,
    updateMovers,
    stepBall,
    checkInteractions
  };
})();
