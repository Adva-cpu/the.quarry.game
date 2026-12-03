GameHub.register({
  id: "sequence_flash",
  icon: "🧠",
  title: "Повтори узор",
  desc: "Запоминай вспышки клеток и повторяй цепочку шаг за шагом",
  timers: [],

  mount(container, hub) {
    const CELLS = 9;

    container.innerHTML = `
      <style>
        .sf-wrap { width:100%; max-width:420px; margin:0 auto; padding:12px 16px 28px; display:flex; flex-direction:column; gap:14px; flex-grow:1; justify-content:space-between; }
        .sf-stats { display:grid; grid-template-columns:1fr 1fr; gap:10px; }
        .sf-stat { background:var(--tg-theme-secondary-bg-color, #1e1e1e); border-radius:12px; padding:10px; text-align:center; }
        .sf-stat-label { font-size:12px; color:var(--tg-theme-hint-color, #999999); margin-bottom:2px; }
        .sf-stat-val { font-size:20px; font-weight:800; }
        .sf-status { background:var(--tg-theme-secondary-bg-color, #1e1e1e); border-radius:14px; padding:12px 14px; font-size:14px; font-weight:700; color:#2ecc71; text-align:center; }
        .sf-board-box { background:rgba(255,255,255,0.04); border-radius:18px; padding:14px; display:flex; justify-content:center; align-items:center; }
        .sf-grid { display:grid; grid-template-columns:repeat(3, 1fr); gap:10px; width:100%; max-width:290px; aspect-ratio:1/1; }
        .sf-cell { border-radius:14px; background:rgba(255,255,255,0.08); border:2px solid rgba(255,255,255,0.1); cursor:pointer; transition:transform 0.08s ease, background 0.12s ease, border-color 0.12s ease; }
        .sf-cell:active { transform:scale(0.95); }
        .sf-cell.flash { background:#2ea6ff; border-color:#8ed0ff; box-shadow:0 0 20px rgba(46,166,255,0.65); }
        .sf-cell.ok { background:rgba(46,204,113,0.45); border-color:#2ecc71; }
        .sf-cell.err { background:rgba(231,76,60,0.65); border-color:#ff6b6b; }
        .sf-start-btn { width:100%; padding:14px; border:none; border-radius:14px; font-size:16px; font-weight:800; cursor:pointer; background:var(--tg-theme-button-color, #2ea6ff); color:var(--tg-theme-button-text-color, #ffffff); }
      </style>
      <div class="sf-wrap">
        <div class="sf-stats">
          <div class="sf-stat">
            <div class="sf-stat-label">Раунд</div>
            <div class="sf-stat-val" id="sf-round">0</div>
          </div>
          <div class="sf-stat">
            <div class="sf-stat-label">Очки</div>
            <div class="sf-stat-val" id="sf-score">0</div>
          </div>
        </div>

        <div class="sf-status" id="sf-status">Нажмите «Старт», чтобы запомнить первую вспышку</div>

        <div class="sf-board-box">
          <div class="sf-grid" id="sf-grid"></div>
        </div>

        <button class="sf-start-btn" id="sf-start">▶ Старт</button>
      </div>
    `;

    let state = "IDLE"; // IDLE | SHOWING | INPUT | GAMEOVER
    let sequence = [];
    let inputIndex = 0;
    let round = 0;
    let score = 0;

    const roundEl = container.querySelector("#sf-round");
    const scoreEl = container.querySelector("#sf-score");
    const statusEl = container.querySelector("#sf-status");
    const gridEl = container.querySelector("#sf-grid");
    const startBtn = container.querySelector("#sf-start");

    const schedule = (fn, ms) => {
      const id = setTimeout(fn, ms);
      this.timers.push(id);
      return id;
    };

    const clearAllTimers = () => {
      for (const id of this.timers) clearTimeout(id);
      this.timers = [];
    };

    const getCells = () => Array.from(gridEl.querySelectorAll(".sf-cell"));

    const flashCell = (idx, className = "flash", duration = 360) => {
      const cells = getCells();
      const cell = cells[idx];
      if (!cell) return;
      cell.classList.add(className);
      schedule(() => {
        cell.classList.remove(className);
      }, duration);
    };

    const playSequence = () => {
      state = "SHOWING";
      statusEl.textContent = `Смотрите внимательно... (шагов: ${sequence.length})`;
      const stepDelay = 560;
      const flashLen = 360;

      sequence.forEach((cellIdx, i) => {
        schedule(() => {
          if (hub.activeGameId !== "sequence_flash" || state !== "SHOWING") return;
          flashCell(cellIdx, "flash", flashLen);
          hub.haptic("impact", "light");
        }, i * stepDelay + 200);
      });

      schedule(() => {
        if (hub.activeGameId !== "sequence_flash" || state !== "SHOWING") return;
        state = "INPUT";
        inputIndex = 0;
        statusEl.textContent = `Ваш ход: повторите ${sequence.length} шаг(а)`;
      }, sequence.length * stepDelay + 320);
    };

    const nextRound = () => {
      round++;
      roundEl.textContent = String(round);
      sequence.push(Math.floor(Math.random() * CELLS));
      playSequence();
    };

    const handleCellClick = (idx) => {
      if (state !== "INPUT") return;

      const expectedIdx = sequence[inputIndex];
      if (idx === expectedIdx) {
        flashCell(idx, "ok", 220);
        hub.haptic("impact", "light");
        inputIndex++;

        if (inputIndex === sequence.length) {
          score += round * 15;
          scoreEl.textContent = String(score);
          hub.saveScore("sequence_flash", score);
          hub.haptic("notification", "success");
          state = "SHOWING";
          statusEl.textContent = `Отлично! Раунд ${round} пройден (+${round * 15})`;
          schedule(() => {
            if (hub.activeGameId === "sequence_flash") nextRound();
          }, 650);
        }
      } else {
        state = "GAMEOVER";
        flashCell(idx, "err", 550);
        flashCell(expectedIdx, "flash", 700);
        hub.saveScore("sequence_flash", score);
        hub.haptic("notification", "error");
        statusEl.textContent = `Ошибка на шаге ${inputIndex + 1} из ${sequence.length}. Итог: ${score} очков`;
        startBtn.textContent = "🔄 Сыграть снова";
        startBtn.style.display = "block";
      }
    };

    for (let i = 0; i < CELLS; i++) {
      const cell = document.createElement("div");
      cell.className = "sf-cell";
      cell.onclick = () => handleCellClick(i);
      gridEl.appendChild(cell);
    }

    startBtn.onclick = () => {
      clearAllTimers();
      sequence = [];
      inputIndex = 0;
      round = 0;
      score = 0;
      roundEl.textContent = "0";
      scoreEl.textContent = "0";
      startBtn.style.display = "none";
      hub.haptic("impact", "medium");
      nextRound();
    };
  },

  unmount() {
    for (const id of this.timers) clearTimeout(id);
    this.timers = [];
  }
});
