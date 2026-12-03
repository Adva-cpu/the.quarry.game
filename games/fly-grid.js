GameHub.register({
  id: "fly_grid",
  icon: "🪰",
  title: "Муха 3×3",
  desc: "Веди «муху» по командам на поле 3×3 и не дай ей вылететь за край",
  timerId: null,

  mount(container, hub) {
    const SIZE = 3;
    const DIRS = [
      { key: "up", label: "↑ Вверх", dr: -1, dc: 0 },
      { key: "down", label: "↓ Вниз", dr: 1, dc: 0 },
      { key: "left", label: "← Влево", dr: 0, dc: -1 },
      { key: "right", label: "→ Вправо", dr: 0, dc: 1 }
    ];

    container.innerHTML = `
      <style>
        .fg-wrap { width:100%; max-width:420px; margin:0 auto; padding:12px 16px 28px; display:flex; flex-direction:column; gap:14px; flex-grow:1; justify-content:space-between; }
        .fg-stats { display:grid; grid-template-columns:1fr 1fr; gap:10px; }
        .fg-stat { background:var(--tg-theme-secondary-bg-color, #1e1e1e); border-radius:12px; padding:10px; text-align:center; }
        .fg-stat-label { font-size:12px; color:var(--tg-theme-hint-color, #999999); margin-bottom:2px; }
        .fg-stat-val { font-size:20px; font-weight:800; }
        .fg-status { background:var(--tg-theme-secondary-bg-color, #1e1e1e); border-radius:14px; padding:12px 14px; font-size:14px; font-weight:700; color:#2ecc71; text-align:center; line-height:1.35; }
        .fg-board-box { background:rgba(255,255,255,0.04); border-radius:18px; padding:16px; display:flex; flex-direction:column; align-items:center; gap:10px; }
        .fg-grid { display:grid; grid-template-columns:repeat(3, 1fr); gap:8px; width:100%; max-width:240px; aspect-ratio:1/1; }
        .fg-cell { border-radius:12px; background:rgba(255,255,255,0.07); border:1px solid rgba(255,255,255,0.12); display:flex; align-items:center; justify-content:center; font-size:26px; transition:background 0.12s ease; }
        .fg-cell.fly { background:rgba(46, 166, 255, 0.28); border-color:#2ea6ff; }
        .fg-toggle-hint { font-size:12px; color:var(--tg-theme-hint-color, #999999); background:none; border:1px solid rgba(150,150,150,0.25); border-radius:10px; padding:5px 10px; cursor:pointer; }
        .fg-controls { display:grid; grid-template-columns:repeat(3, 1fr); gap:8px; max-width:270px; width:100%; margin:0 auto; }
        .fg-cmd-btn { height:52px; border:none; border-radius:12px; font-size:14px; font-weight:800; background:var(--tg-theme-button-color, #2ea6ff); color:var(--tg-theme-button-text-color, #ffffff); cursor:pointer; }
        .fg-cmd-btn:disabled { opacity:0.35; cursor:default; }
        .fg-start-btn { width:100%; padding:14px; border:none; border-radius:14px; font-size:16px; font-weight:800; cursor:pointer; background:#2ecc71; color:#0b1f12; }
      </style>
      <div class="fg-wrap">
        <div class="fg-stats">
          <div class="fg-stat">
            <div class="fg-stat-label">Ходов удержано</div>
            <div class="fg-stat-val" id="fg-steps">0</div>
          </div>
          <div class="fg-stat">
            <div class="fg-stat-label">Очки</div>
            <div class="fg-stat-val" id="fg-score">0</div>
          </div>
        </div>

        <div class="fg-status" id="fg-status">Старт в центре поля 3×3. Нажмите «Старт»</div>

        <div class="fg-board-box">
          <div class="fg-grid" id="fg-grid"></div>
          <button class="fg-toggle-hint" id="fg-toggle-grid">👁 Скрыть/показать поле (тренировка в уме)</button>
        </div>

        <div class="fg-controls">
          <div></div>
          <button class="fg-cmd-btn" data-dir="up" disabled>↑ Вверх</button>
          <div></div>
          <button class="fg-cmd-btn" data-dir="left" disabled>← Влево</button>
          <button class="fg-cmd-btn" data-dir="down" disabled>↓ Вниз</button>
          <button class="fg-cmd-btn" data-dir="right" disabled>→ Вправо</button>
        </div>

        <button class="fg-start-btn" id="fg-start">▶ Старт</button>
      </div>
    `;

    let state = "IDLE"; // IDLE | PLAYING | GAMEOVER
    let r = 1;
    let c = 1;
    let steps = 0;
    let score = 0;
    let hideGrid = false;

    const stepsEl = container.querySelector("#fg-steps");
    const scoreEl = container.querySelector("#fg-score");
    const statusEl = container.querySelector("#fg-status");
    const gridEl = container.querySelector("#fg-grid");
    const startBtn = container.querySelector("#fg-start");
    const toggleBtn = container.querySelector("#fg-toggle-grid");
    const cmdBtns = Array.from(container.querySelectorAll(".fg-cmd-btn"));

    const renderGrid = () => {
      gridEl.innerHTML = "";
      for (let row = 0; row < SIZE; row++) {
        for (let col = 0; col < SIZE; col++) {
          const cell = document.createElement("div");
          cell.className = "fg-cell";
          const isFlyHere = !hideGrid && row === r && col === c && state !== "IDLE";
          if (isFlyHere) {
            cell.classList.add("fly");
            cell.textContent = "🪰";
          } else if (hideGrid && state === "PLAYING") {
            cell.textContent = "?";
          }
          gridEl.appendChild(cell);
        }
      }
    };

    const setControlsEnabled = (enabled) => {
      cmdBtns.forEach((b) => {
        b.disabled = !enabled;
      });
    };

    const startGame = () => {
      r = 1;
      c = 1;
      steps = 0;
      score = 0;
      state = "PLAYING";
      stepsEl.textContent = "0";
      scoreEl.textContent = "0";
      statusEl.textContent = "Муха в центре (ряд 2, столб 2). Давайте команду!";
      startBtn.style.display = "none";
      setControlsEnabled(true);
      hub.haptic("impact", "medium");
      renderGrid();
    };

    const handleCommand = (dirKey) => {
      if (state !== "PLAYING") return;
      const dir = DIRS.find((d) => d.key === dirKey);
      if (!dir) return;

      const nr = r + dir.dr;
      const nc = c + dir.dc;

      if (nr < 0 || nr >= SIZE || nc < 0 || nc >= SIZE) {
        state = "GAMEOVER";
        setControlsEnabled(false);
        hub.saveScore("fly_grid", score);
        hub.haptic("notification", "error");
        statusEl.textContent = `Муха улетела за край по команде «${dir.label}»! Итог: ${score} очков`;
        startBtn.textContent = "🔄 Сыграть снова";
        startBtn.style.display = "block";
        renderGrid();
        return;
      }

      r = nr;
      c = nc;
      steps++;
      score += 10 + Math.min(25, Math.floor(steps / 3) * 5);
      stepsEl.textContent = String(steps);
      scoreEl.textContent = String(score);
      statusEl.textContent = `Команда «${dir.label}» выполнена! Удержано ходов: ${steps}`;
      hub.haptic("impact", "light");
      renderGrid();
    };

    cmdBtns.forEach((btn) => {
      btn.onclick = () => handleCommand(btn.dataset.dir);
    });

    toggleBtn.onclick = () => {
      hideGrid = !hideGrid;
      hub.haptic("impact", "light");
      renderGrid();
    };

    startBtn.onclick = startGame;
    renderGrid();
  },

  unmount() {
    clearTimeout(this.timerId);
  }
});
