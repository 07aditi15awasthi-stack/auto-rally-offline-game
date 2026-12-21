// Find the canvas in the HTML page and get its 2D drawing tools.
const canvas = document.querySelector("#game-canvas");
const ctx = canvas.getContext("2d");
let audioContext = null;

function prepareAudio() {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!audioContext && AudioContextClass) {
    audioContext = new AudioContextClass();
  }
  if (audioContext?.state === "suspended") {
    audioContext.resume().catch(() => {});
  }
}

function playGameSound(kind) {
  if (game.soundMuted) return;
  prepareAudio();
  if (!audioContext) return;

  const now = audioContext.currentTime;
  const isCoin = kind === "coin";
  const isPowerUp = kind === "power";
  const duration = isCoin ? 0.14 : isPowerUp ? 0.2 : 0.24;
  const oscillator = audioContext.createOscillator();
  const volume = audioContext.createGain();
  oscillator.type = isCoin || isPowerUp ? "sine" : "sawtooth";
  oscillator.frequency.setValueAtTime(isCoin ? 720 : isPowerUp ? 480 : 150, now);
  oscillator.frequency.exponentialRampToValueAtTime(isCoin ? 1100 : isPowerUp ? 850 : 55, now + duration);
  volume.gain.setValueAtTime(0.0001, now);
  volume.gain.exponentialRampToValueAtTime(0.12, now + 0.015);
  volume.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  oscillator.connect(volume);
  volume.connect(audioContext.destination);
  oscillator.start(now);
  oscillator.stop(now + duration);
}

function loadBestTime() {
  try {
    const savedTime = Number(window.localStorage.getItem("autoRallyBestTime"));
    return savedTime > 0 ? savedTime : null;
  } catch {
    // The game can still run if this browser does not allow local storage.
    return null;
  }
}

function saveBestTime(seconds) {
  try {
    window.localStorage.setItem("autoRallyBestTime", String(seconds));
  } catch {
    // Saving is optional; the race remains playable if storage is unavailable.
  }
}

// These values describe the game area. The canvas is resized to match the screen.
const game = {
  width: 800,
  height: 500,
  trackCenterX: 400,
  trackCenterY: 270,
  trackOuterRadiusX: 302,
  trackOuterRadiusY: 210,
  trackInnerRadiusX: 158,
  trackInnerRadiusY: 68,
  laneOffset: 0,
  speed: 170,
  minSpeed: 90,
  maxSpeed: 300,
  score: 0,
  crashes: 0,
  raceTime: 0,
  raceDistance: 0,
  lapLength: 2040,
  totalLaps: 3,
  started: false,
  countdownRemaining: null,
  raceFinished: false,
  bestTime: loadBestTime(),
  newRecord: false,
  soundMuted: false,
  shieldActive: false,
  coins: [
    { distance: 330, lane: -24, collectedLap: -1 },
    { distance: 1020, lane: 26, collectedLap: -1 },
    { distance: 1640, lane: 0, collectedLap: -1 },
  ],
  obstacles: [
    { distance: 650, lane: 28, hitLap: -1 },
    { distance: 1320, lane: -26, hitLap: -1 },
    { distance: 1810, lane: 18, hitLap: -1 },
  ],
  powerUp: { distance: 1480, lane: 0, collectedLap: -1 },
};

function resizeCanvas() {
  // Use a larger internal canvas on high-resolution screens so drawings stay crisp.
  const pixelRatio = window.devicePixelRatio || 1;
  const bounds = canvas.getBoundingClientRect();
  canvas.width = Math.round(bounds.width * pixelRatio);
  canvas.height = Math.round(bounds.height * pixelRatio);
  ctx.setTransform(canvas.width / game.width, 0, 0, canvas.height / game.height, 0, 0);
  drawScene();
}

function drawScene() {
  const { width, height } = game;
  const centerX = game.trackCenterX;
  const centerY = game.trackCenterY;
  const middleRadiusX = (game.trackOuterRadiusX + game.trackInnerRadiusX) / 2;
  const middleRadiusY = (game.trackOuterRadiusY + game.trackInnerRadiusY) / 2;

  // Grass background and the three oval shapes that form a closed racing track.
  ctx.fillStyle = "#3c9a58";
  ctx.fillRect(0, 0, width, height);

  ctx.beginPath();
  ctx.ellipse(centerX, centerY, game.trackOuterRadiusX, game.trackOuterRadiusY, 0, 0, Math.PI * 2);
  ctx.fillStyle = "#424957";
  ctx.fill();
  ctx.strokeStyle = "#e5dfc9";
  ctx.lineWidth = 7;
  ctx.stroke();

  // The grassy infield makes the road visibly loop back on itself.
  ctx.beginPath();
  ctx.ellipse(centerX, centerY, game.trackInnerRadiusX, game.trackInnerRadiusY, 0, 0, Math.PI * 2);
  ctx.fillStyle = "#3c9a58";
  ctx.fill();
  ctx.strokeStyle = "#e5dfc9";
  ctx.lineWidth = 7;
  ctx.stroke();

  // Dashed lane follows the oval, and the start/finish line sits at its top.
  ctx.beginPath();
  ctx.ellipse(centerX, centerY, middleRadiusX, middleRadiusY, 0, 0, Math.PI * 2);
  ctx.fillStyle = "#f7f5e9";
  ctx.strokeStyle = "#f7f5e9";
  ctx.lineWidth = 3;
  ctx.setLineDash([17, 15]);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(centerX, centerY - game.trackOuterRadiusY);
  ctx.lineTo(centerX, centerY - game.trackInnerRadiusY);
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 5;
  ctx.setLineDash([8, 6]);
  ctx.stroke();
  ctx.setLineDash([]);

  const currentLapIndex = Math.floor(game.raceDistance / game.lapLength);

  // Coins and obstacles are placed at distances around the oval track.
  for (const coin of game.coins) {
    if (coin.collectedLap === currentLapIndex) continue;
    const point = getTrackPoint(coin.distance, coin.lane);
    ctx.beginPath();
    ctx.fillStyle = "#ffd34d";
    ctx.arc(point.x, point.y, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.fillStyle = "#fff1a8";
    ctx.arc(point.x - 4, point.y - 5, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  for (const obstacle of game.obstacles) {
    const point = getTrackPoint(obstacle.distance, obstacle.lane);
    ctx.fillStyle = "#ef7047";
    roundedRect(point.x - 18, point.y - 16, 36, 32, 6);
    ctx.fillStyle = "#ffd2a5";
    ctx.fillRect(point.x - 10, point.y - 5, 20, 5);
  }

  if (game.powerUp.collectedLap !== currentLapIndex) {
    const point = getTrackPoint(game.powerUp.distance, game.powerUp.lane);
    drawShield(point.x, point.y, 1);
  }

  // The rickshaw follows the track. Its lane offset lets the player steer inward/outward.
  const carPoint = getTrackPoint(game.raceDistance, game.laneOffset);
  const carAngle = (-Math.PI / 2) + (game.raceDistance / game.lapLength) * Math.PI * 2;
  const tangentX = -carPoint.radiusX * Math.sin(carAngle);
  const tangentY = carPoint.radiusY * Math.cos(carAngle);
  const carRotation = Math.atan2(tangentY, tangentX) + Math.PI / 2;
  ctx.save();
  ctx.translate(carPoint.x, carPoint.y);
  ctx.rotate(carRotation);

  if (game.shieldActive) {
    ctx.beginPath();
    ctx.ellipse(0, 0, 36, 52, 0, 0, Math.PI * 2);
    ctx.strokeStyle = "#68e0ff";
    ctx.lineWidth = 5;
    ctx.stroke();
  }
  drawCar(0, -46);
  ctx.restore();

  // A small score display in the top-left corner.
  ctx.fillStyle = "#20252c";
  roundedRect(16, 16, 145, 62, 10);
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 16px system-ui";
  ctx.fillText(`COINS: ${game.score}`, 28, 40);
  ctx.font = "12px system-ui";
  ctx.fillText(`BEST: ${game.bestTime ? formatTime(game.bestTime) : "--:--"}`, 28, 63);

  ctx.fillStyle = "#20252c";
  roundedRect(width - 148, 16, 132, 62, 10);
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 16px system-ui";
  ctx.fillText(`CRASHES: ${game.crashes}`, width - 138, 41);
  ctx.font = "12px system-ui";
  ctx.fillText(`SHIELD: ${game.shieldActive ? "READY" : "NONE"}`, width - 138, 64);

  ctx.fillStyle = "#20252c";
  roundedRect(width / 2 - 82, 16, 164, 38, 10);
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 15px system-ui";
  const currentLap = Math.min(Math.floor(game.raceDistance / game.lapLength) + 1, game.totalLaps);
  ctx.fillText(`LAP ${currentLap}/${game.totalLaps}  ${formatTime(game.raceTime)}`, width / 2 - 70, 41);
  ctx.font = "12px system-ui";
  ctx.fillText(`SPEED: ${Math.round(game.speed)}`, width / 2 - 34, 68);

  if (!game.started && !game.raceFinished) {
    ctx.fillStyle = "#101713cc";
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.font = "bold 40px system-ui";
    ctx.fillText(
      game.countdownRemaining === null ? "READY TO RACE?" : String(Math.max(1, Math.ceil(game.countdownRemaining))),
      width / 2,
      height / 2,
    );
    ctx.font = "18px system-ui";
    ctx.fillText(
      game.countdownRemaining === null ? "Tap Start Race when you are ready" : "Get ready!",
      width / 2,
      height / 2 + 34,
    );
    ctx.textAlign = "left";
  }

  if (game.raceFinished) {
    ctx.fillStyle = "#101713cc";
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.font = "bold 42px system-ui";
    ctx.fillText("RACE FINISHED!", width / 2, height / 2 - 8);
    ctx.font = "20px system-ui";
    ctx.fillText(`Your time: ${formatTime(game.raceTime)}`, width / 2, height / 2 + 32);
    ctx.font = "16px system-ui";
    ctx.fillText(game.newRecord ? "New best time!" : `Best time: ${formatTime(game.bestTime)}`, width / 2, height / 2 + 62);
    ctx.textAlign = "left";
  }
}

function formatTime(seconds) {
  const minutes = Math.floor(seconds / 60).toString().padStart(2, "0");
  const remainingSeconds = Math.floor(seconds % 60).toString().padStart(2, "0");
  return `${minutes}:${remainingSeconds}`;
}

function drawCar(centerX, topY) {
  // Auto-rickshaw wheels: one front wheel and two rear wheels.
  ctx.fillStyle = "#171b20";
  roundedRect(centerX - 5, topY + 2, 10, 22, 4);
  roundedRect(centerX - 29, topY + 59, 10, 25, 4);
  roundedRect(centerX + 19, topY + 59, 10, 25, 4);

  // Green three-wheeler body.
  ctx.beginPath();
  ctx.moveTo(centerX - 14, topY + 15);
  ctx.lineTo(centerX + 14, topY + 15);
  ctx.lineTo(centerX + 23, topY + 38);
  ctx.lineTo(centerX + 22, topY + 77);
  ctx.quadraticCurveTo(centerX, topY + 91, centerX - 22, topY + 77);
  ctx.lineTo(centerX - 23, topY + 38);
  ctx.closePath();
  ctx.fillStyle = "#16885a";
  ctx.fill();
  ctx.strokeStyle = "#0d5d3c";
  ctx.lineWidth = 3;
  ctx.stroke();

  // Yellow canopy makes the vehicle look like an auto-rickshaw.
  ctx.fillStyle = "#f5bf32";
  roundedRect(centerX - 19, topY + 28, 38, 38, 10);
  ctx.fillStyle = "#25343a";
  roundedRect(centerX - 14, topY + 35, 28, 20, 5);
  ctx.fillStyle = "#c8e6ea";
  roundedRect(centerX - 11, topY + 37, 22, 8, 3);

  // Front lights and small rear seat detail.
  ctx.fillStyle = "#fff4ad";
  ctx.fillRect(centerX - 12, topY + 19, 7, 5);
  ctx.fillRect(centerX + 5, topY + 19, 7, 5);
  ctx.fillStyle = "#f5bf32";
  roundedRect(centerX - 13, topY + 69, 26, 7, 3);
}

function roundedRect(x, y, width, height, radius) {
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, radius);
  ctx.fill();
}

// Move the car in response to keyboard keys.
window.addEventListener("keydown", (event) => {
  prepareAudio();
  const key = event.key.toLowerCase();

  // Stop the arrow keys from scrolling the browser page while playing.
  if (["arrowleft", "arrowright", "arrowup", "arrowdown"].includes(key)) {
    event.preventDefault();
  }

  if (key === "arrowleft" || key === "a") {
    game.laneOffset -= 12;
  }
  if (key === "arrowright" || key === "d") {
    game.laneOffset += 12;
  }
  if (key === "arrowup" || key === "w") {
    game.speed = Math.min(game.maxSpeed, game.speed + 15);
  }
  if (key === "arrowdown" || key === "s") {
    game.speed = Math.max(game.minSpeed, game.speed - 15);
  }

  clampLaneOffset();

  drawScene();
});

// Phone players can tap these buttons instead of using a keyboard.
document.querySelectorAll("[data-action]").forEach((button) => {
  button.addEventListener("click", () => {
    prepareAudio();
    const action = button.dataset.action;

    if (action === "left") game.laneOffset -= 24;
    if (action === "right") game.laneOffset += 24;
    if (action === "gas") game.speed = Math.min(game.maxSpeed, game.speed + 18);
    if (action === "brake") game.speed = Math.max(game.minSpeed, game.speed - 18);

    clampLaneOffset();
    drawScene();
  });
});

const soundToggle = document.querySelector("#sound-toggle");
soundToggle.addEventListener("click", () => {
  prepareAudio();
  game.soundMuted = !game.soundMuted;
  soundToggle.textContent = game.soundMuted ? "Sound: Off" : "Sound: On";
  soundToggle.setAttribute("aria-pressed", String(game.soundMuted));
});

const startButton = document.querySelector("#start-button");
startButton.addEventListener("click", () => {
  if (game.started || game.countdownRemaining !== null) return;
  prepareAudio();
  game.countdownRemaining = 3;
  startButton.textContent = "Get ready…";
  startButton.disabled = true;
});

document.querySelector("#restart-button").addEventListener("click", () => {
  window.location.reload();
});

window.addEventListener("resize", resizeCanvas);
resizeCanvas();

// Keep the road moving smoothly. Delta time makes the speed consistent across computers.
let previousFrameTime = 0;
function animateRoad(timestamp) {
  const secondsSinceLastFrame = previousFrameTime
    ? Math.min((timestamp - previousFrameTime) / 1000, 0.05)
    : 0;
  previousFrameTime = timestamp;

  if (game.countdownRemaining !== null) {
    game.countdownRemaining -= secondsSinceLastFrame;
    if (game.countdownRemaining <= 0) {
      game.countdownRemaining = null;
      game.started = true;
    }
  }

  if (!game.started && !game.raceFinished) {
    drawScene();
    window.requestAnimationFrame(animateRoad);
    return;
  }

  if (!game.raceFinished) {
    game.raceTime += secondsSinceLastFrame;
    game.raceDistance += game.speed * secondsSinceLastFrame;
    if (game.raceDistance >= game.lapLength * game.totalLaps) {
      game.raceDistance = game.lapLength * game.totalLaps;
      game.raceFinished = true;
      if (!game.bestTime || game.raceTime < game.bestTime) {
        game.bestTime = game.raceTime;
        game.newRecord = true;
        saveBestTime(game.bestTime);
      }
    }
  }

  if (game.raceFinished) {
    drawScene();
    window.requestAnimationFrame(animateRoad);
    return;
  }

  const currentLapIndex = Math.floor(game.raceDistance / game.lapLength);
  for (const coin of game.coins) {
    if (coin.collectedLap !== currentLapIndex && isNearTrackItem(coin)) {
      game.score += 1;
      coin.collectedLap = currentLapIndex;
      playGameSound("coin");
    }
  }

  if (game.powerUp.collectedLap !== currentLapIndex && isNearTrackItem(game.powerUp)) {
    game.shieldActive = true;
    game.powerUp.collectedLap = currentLapIndex;
    playGameSound("power");
  }

  for (const obstacle of game.obstacles) {
    if (obstacle.hitLap !== currentLapIndex && isNearTrackItem(obstacle)) {
      obstacle.hitLap = currentLapIndex;
      if (game.shieldActive) {
        game.shieldActive = false;
        playGameSound("power");
      } else {
        game.crashes += 1;
        playGameSound("crash");
      }
    }
  }

  drawScene();
  window.requestAnimationFrame(animateRoad);
}

function getTrackPoint(distance, laneOffset = 0) {
  const angle = (-Math.PI / 2) + (distance / game.lapLength) * Math.PI * 2;
  const radiusX = (game.trackOuterRadiusX + game.trackInnerRadiusX) / 2 + laneOffset;
  const radiusY = (game.trackOuterRadiusY + game.trackInnerRadiusY) / 2 + laneOffset * 0.55;
  return {
    x: game.trackCenterX + radiusX * Math.cos(angle),
    y: game.trackCenterY + radiusY * Math.sin(angle),
    radiusX,
    radiusY,
  };
}

function trackDistanceGap(distance) {
  const progress = game.raceDistance % game.lapLength;
  const halfLap = game.lapLength / 2;
  return ((distance - progress + halfLap + game.lapLength) % game.lapLength) - halfLap;
}

function isNearTrackItem(item) {
  return Math.abs(trackDistanceGap(item.distance)) < 34
    && Math.abs(item.lane - game.laneOffset) < 38;
}

function clampLaneOffset() {
  game.laneOffset = Math.max(-40, Math.min(40, game.laneOffset));
}

function drawShield(centerX, centerY, scale) {
  ctx.beginPath();
  ctx.moveTo(centerX, centerY - 17 * scale);
  ctx.lineTo(centerX + 14 * scale, centerY - 10 * scale);
  ctx.lineTo(centerX + 11 * scale, centerY + 7 * scale);
  ctx.lineTo(centerX, centerY + 17 * scale);
  ctx.lineTo(centerX - 11 * scale, centerY + 7 * scale);
  ctx.lineTo(centerX - 14 * scale, centerY - 10 * scale);
  ctx.closePath();
  ctx.fillStyle = "#22c9ed";
  ctx.fill();
  ctx.strokeStyle = "#e5fbff";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 13px system-ui";
  ctx.textAlign = "center";
  ctx.fillText("S", centerX, centerY + 5 * scale);
  ctx.textAlign = "left";
}

window.requestAnimationFrame(animateRoad);

// On a secure website, cache the game files so the game can open without internet later.
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./service-worker.js").catch(() => {
      // The game still runs normally when offline caching is not available.
    });
  });
}
