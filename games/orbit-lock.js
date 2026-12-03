GameHub.register({
  id: "orbit_lock",
  icon: "🎯",
  title: "Orbit Lock",
  desc: "Поймай бегущий шар в зелёной зоне",
  rafId: null,
  onResize: null,

  mount(container, hub) {
    container.innerHTML = `
      <div style="flex-grow:1; display:flex; flex-direction:column; justify-content:space-between; width:100%;">
        <div id="ol-area" style="flex-grow:1; display:flex; align-items:center; justify-content:center; width:100%; position:relative;">
          <canvas id="ol-canvas"></canvas>
        </div>
        <div style="padding:16px; text-align:center; font-size:14px; color:var(--tg-theme-hint-color, #888888);">
          Тапни по экрану, когда шар в зелёной зоне
        </div>
      </div>
    `;

    const area = container.querySelector("#ol-area");
    const canvas = container.querySelector("#ol-canvas");
    const ctx = canvas.getContext("2d");

    let width = 0;
    let height = 0;
    let centerX = 0;
    let centerY = 0;
    let radius = 0;

    let state = "START"; // START, PLAYING, GAMEOVER
    let score = 0;
    let ballAngle = 0;
    let speed = 2.4;
    let direction = 1;
    let targetStart = 0;
    let targetSize = 0.75;
    let pulseScale = 1;
    let lastTime = performance.now();

    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      width = area.clientWidth;
      height = area.clientHeight;
      if (!width || !height) return;
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      canvas.style.width = width + "px";
      canvas.style.height = height + "px";
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      centerX = width / 2;
      centerY = height / 2;
      radius = Math.min(width, height) * 0.34;
    };

    this.onResize = resize;
    window.addEventListener("resize", resize);
    resize();

    const normalizeAngle = (angle) => ((angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);

    const spawnTarget = () => {
      const minGap = 1.2;
      const randomOffset = minGap + Math.random() * (Math.PI * 2 - minGap * 2);
      targetStart = (ballAngle + randomOffset) % (Math.PI * 2);
      targetSize = Math.max(0.25, 0.75 - score * 0.022);
    };

    const isBallInTarget = () => {
      const a = normalizeAngle(ballAngle);
      const start = normalizeAngle(targetStart);
      const end = normalizeAngle(start + targetSize);
      const tol = 0.06;
      const startTol = normalizeAngle(start - tol);
      const endTol = normalizeAngle(end + tol);
      return startTol < endTol ? (a >= startTol && a <= endTol) : (a >= startTol || a <= endTol);
    };

    const startRound = () => {
      score = 0;
      speed = 2.4;
      direction = 1;
      ballAngle = -Math.PI / 2;
      spawnTarget();
      state = "PLAYING";
      hub.haptic("impact", "light");
    };

    area.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      if (state === "START" || state === "GAMEOVER") {
        startRound();
        return;
      }

      if (state === "PLAYING") {
        if (isBallInTarget()) {
          score++;
          pulseScale = 1.12;
          direction *= -1;
          speed = Math.min(5.5, 2.4 + score * 0.14);
          spawnTarget();
          hub.saveScore("orbit_lock", score);
          hub.haptic("impact", "medium");
        } else {
          state = "GAMEOVER";
          hub.haptic("notification", "error");
        }
      }
    });

    const loop = (now) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      if (width > 0 && height > 0) {
        if (state === "PLAYING") ballAngle += speed * direction * dt;
        if (pulseScale > 1) pulseScale = Math.max(1, pulseScale - dt * 1.5);

        ctx.clearRect(0, 0, width, height);
        const r = radius * pulseScale;

        ctx.beginPath();
        ctx.arc(centerX, centerY, r, 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(150, 150, 150, 0.2)";
        ctx.lineWidth = 18;
        ctx.stroke();

        if (state === "PLAYING" || state === "GAMEOVER") {
          ctx.beginPath();
          ctx.arc(centerX, centerY, r, targetStart, targetStart + targetSize);
          ctx.strokeStyle = state === "GAMEOVER" ? "#ff4d4d" : "#2ecc71";
          ctx.lineWidth = 18;
          ctx.lineCap = "round";
          ctx.stroke();
        }

        const bx = centerX + Math.cos(ballAngle) * r;
        const by = centerY + Math.sin(ballAngle) * r;
        ctx.beginPath();
        ctx.arc(bx, by, 12, 0, Math.PI * 2);
        ctx.fillStyle = "#ffffff";
        ctx.fill();

        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const textColor = getComputedStyle(document.body).color || "#ffffff";

        if (state === "START") {
          ctx.fillStyle = textColor;
          ctx.font = "bold 24px sans-serif";
          ctx.fillText("ТАПНИ", centerX, centerY - 12);
          ctx.font = "16px sans-serif";
          ctx.fillStyle = "#888888";
          ctx.fillText("чтобы начать", centerX, centerY + 16);
        } else if (state === "PLAYING") {
          ctx.fillStyle = textColor;
          ctx.font = "bold 56px sans-serif";
          ctx.fillText(score, centerX, centerY);
        } else if (state === "GAMEOVER") {
          ctx.fillStyle = "#ff4d4d";
          ctx.font = "bold 22px sans-serif";
          ctx.fillText("ПРОМАХ!", centerX, centerY - 32);
          ctx.fillStyle = textColor;
          ctx.font = "bold 48px sans-serif";
          ctx.fillText(score, centerX, centerY + 14);
          ctx.fillStyle = "#888888";
          ctx.font = "14px sans-serif";
          ctx.fillText("Тапни для рестарта", centerX, centerY + 52);
        }
      }

      this.rafId = requestAnimationFrame(loop);
    };

    this.rafId = requestAnimationFrame(loop);
  },

  unmount() {
    if (this.rafId) cancelAnimationFrame(this.rafId);
    if (this.onResize) window.removeEventListener("resize", this.onResize);
  }
});
