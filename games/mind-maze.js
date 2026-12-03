GameHub.register({
  id: "mind_maze",
  icon: "🧭",
  title: "Лабиринт в уме",
  desc: "Пройди маршрут по командам и выйди обратно после разворота на 180°",
  timers: [],

  mount(container, hub) {
    // Команды из упражнения: Прямо (шаг вперёд), Направо (поворот +90° и шаг), Налево (поворот -90° и шаг)
    const COMMANDS = [
      { key: "F", label: "↑ Прямо", short: "Прямо" },
      { key: "R", label: "↱ Направо", short: "Направо" },
      { key: "L", label: "↰ Налево", short: "Налево" }
    ];

    // Направления: 0 = Север (вверх), 1 = Восток (вправо), 2 = Юг (вниз), 3 = Запад (влево)
    const DIRS = [
      { dr: -1, dc: 0, arrow: "↑" },
      { dr: 0, dc: 1, arrow: "→" },
      { dr: 1, dc: 0, arrow: "↓" },
      { dr: 0, dc: -1, arrow: "←" }
    ];

    container.innerHTML = `
      <style>
        .mm-wrap { width:100%; max-width:420px; margin:0 auto; padding:12px 16px 28px; display:flex; flex-direction:column; gap:14px; flex-grow:1; justify-content:space-between; }
        .mm-stats { display:grid; grid-template-columns:1fr 1fr; gap:10px; }
        .mm-stat { background:var(--tg-theme-secondary-bg-color, #1e1e1e); border-radius:12px; padding:10px; text-align:center; }
        .mm-stat-label { font-size:12px; color:var(--tg-theme-hint-color, #999999); margin-bottom:2px; }
        .mm-stat-val { font-size:20px; font-weight:800; }
        .mm-status { background:var(--tg-theme-secondary-bg-color, #1e1e1e); border-radius:14px; padding:12px 14px; font-size:14px; font-weight:700; color:#2ecc71; text-align:center; line-height:1.35; }
        .mm-stage { background:rgba(255,255,255,0.04); border-radius:18px; padding:18px 14px; min-height:200px; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:12px; text-align:center; }
        .mm-step-badge { font-size:12px; font-weight:700; padding:4px 10px; border-radius:999px; background:rgba(255,255,255,0.08); color:var(--tg-theme-hint-color, #bbbbbb); }
        .mm-big-cmd { font-size:32px; font-weight:900; color:#2ea6ff; min-height:42px; }
        .mm-progress-dots { display:flex; flex-wrap:wrap; justify-content:center; gap:6px; max-width:300px; }
        .mm-dot { width:10px; height:10px; border-radius:50%; background:rgba(160,160,160,0.25); }
        .mm-dot.done { background:#2ecc71; }
        .mm-dot.curr { background:#2ea6ff; transform:scale(1.25); }
        .mm-canvas-box { display:none; flex-direction:column; align-items:center; gap:6px; }
        .mm-controls { display:grid; grid-template-columns:repeat(3, 1fr); gap:8px; }
        .mm-btn { height:54px; border:none; border-radius:12px; font-size:14px; font-weight:800; background:var(--tg-theme-button-color, #2ea6ff); color:var(--tg-theme-button-text-color, #ffffff); cursor:pointer; }
        .mm-btn:disabled { opacity:0.35; cursor:default; }
        .mm-start-btn { width:100%; padding:14px; border:none; border-radius:14px; font-size:16px; font-weight:800; cursor:pointer; background:#2ecc71; color:#0b1f12; }
      </style>
      <div class="mm-wrap">
        <div class="mm-stats">
          <div class="mm-stat">
            <div class="mm-stat-label">Уровень (колен)</div>
            <div class="mm-stat-val" id="mm-level">1 (3)</div>
          </div>
          <div class="mm-stat">
            <div class="mm-stat-label">Очки</div>
            <div class="mm-stat-val" id="mm-score">0</div>
          </div>
        </div>

        <div class="mm-status" id="mm-status">Вход в лабиринт по командам, затем разворот на 180° и выход обратно</div>

        <div class="mm-stage">
          <div class="mm-step-badge" id="mm-badge">Готов к старту</div>
          <div class="mm-big-cmd" id="mm-cmd">🧭</div>
          <div class="mm-progress-dots" id="mm-dots"></div>
          <div class="mm-canvas-box" id="mm-review-box">
            <canvas id="mm-canvas" width="220" height="160"></canvas>
            <div style="font-size:12px; color:var(--tg-theme-hint-color, #999999);">Схема маршрута (старт — зелёный, тупик — синий)</div>
          </div>
        </div>

        <div class="mm-controls">
          <button class="mm-btn" data-cmd="L" disabled>↰ Налево</button>
          <button class="mm-btn" data-cmd="F" disabled>↑ Прямо</button>
          <button class="mm-btn" data-cmd="R" disabled>↱ Направо</button>
        </div>

        <button class="mm-start-btn" id="mm-start">▶ Начать маршрут</button>
      </div>
    `;

    let state = "IDLE"; // IDLE | SHOWING | EXITING | DONE
    let level = 1;
    let score = 0;
    let entryCommands = []; // массив "F" | "L" | "R"
    let expectedExit = [];  // обратный путь после разворота на 180°
    let exitStepIdx = 0;

    const levelEl = container.querySelector("#mm-level");
    const scoreEl = container.querySelector("#mm-score");
    const statusEl = container.querySelector("#mm-status");
    const badgeEl = container.querySelector("#mm-badge");
    const cmdEl = container.querySelector("#mm-cmd");
    const dotsEl = container.querySelector("#mm-dots");
    const reviewBox = container.querySelector("#mm-review-box");
    const canvasEl = container.querySelector("#mm-canvas");
    const startBtn = container.querySelector("#mm-start");
    const cmdBtns = Array.from(container.querySelectorAll(".mm-btn"));

    const schedule = (fn, ms) => {
      const id = setTimeout(fn, ms);
      this.timers.push(id);
      return id;
    };

    const clearAllTimers = () => {
      for (const id of this.timers) clearTimeout(id);
      this.timers = [];
    };

    const setControlsEnabled = (enabled) => {
      cmdBtns.forEach((b) => {
        b.disabled = !enabled;
      });
    };

    // Генерация пути без самопересечений и вычисление точного обратного выхода после разворота на 180°
    const buildMazeRoute = (len) => {
      for (let attempt = 0; attempt < 200; attempt++) {
        let r = 0;
        let c = 0;
        let dir = 0; // смотрим на Север
        const visited = new Set(["0,0"]);
        const points = [{ r: 0, c: 0, dir }];
        const cmds = [];
        let ok = true;

        for (let step = 0; step < len; step++) {
          const choices = step === 0 ? ["F"] : ["F", "L", "R"];
          // Перемешиваем варианты
          for (let i = choices.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [choices[i], choices[j]] = [choices[j], choices[i]];
          }

          let moved = false;
          for (const ch of choices) {
            let nextDir = dir;
            if (ch === "R") nextDir = (dir + 1) % 4;
            else if (ch === "L") nextDir = (dir + 3) % 4;

            const nr = r + DIRS[nextDir].dr;
            const nc = c + DIRS[nextDir].dc;
            const key = `${nr},${nc}`;
            if (!visited.has(key)) {
              visited.add(key);
              r = nr;
              c = nc;
              dir = nextDir;
              cmds.push(ch);
              points.push({ r, c, dir });
              moved = true;
              break;
            }
          }

          if (!moved) {
            ok = false;
            break;
          }
        }

        if (ok && cmds.length === len) {
          // Вычисляем команды обратного выхода после разворота на 180° в конечной точке
          const exitCmds = [];
          let curDir = (points[points.length - 1].dir + 2) % 4; // разворот на 180°

          for (let i = points.length - 1; i > 0; i--) {
            const from = points[i];
            const to = points[i - 1];
            const dr = to.r - from.r;
            const dc = to.c - from.c;
            const targetDir = DIRS.findIndex((d) => d.dr === dr && d.dc === dc);

            const diff = (targetDir - curDir + 4) % 4;
            if (diff === 0) exitCmds.push("F");
            else if (diff === 1) exitCmds.push("R");
            else if (diff === 3) exitCmds.push("L");
            curDir = targetDir;
          }

          return { entry: cmds, exit: exitCmds, points };
        }
      }
      return null;
    };

    const drawRouteSchema = (points) => {
      reviewBox.style.display = "flex";
      const ctx = canvasEl.getContext("2d");
      const w = canvasEl.width;
      const h = canvasEl.height;
      ctx.clearRect(0, 0, w, h);

      const rs = points.map((p) => p.r);
      const cs = points.map((p) => p.c);
      const minR = Math.min(...rs);
      const maxR = Math.max(...rs);
      const minC = Math.min(...cs);
      const maxC = Math.max(...cs);

      const spanR = Math.max(1, maxR - minR);
      const spanC = Math.max(1, maxC - minC);
      const pad = 24;
      const scale = Math.min((w - pad * 2) / spanC, (h - pad * 2) / spanR, 34);

      const offsetX = (w - spanC * scale) / 2;
      const offsetY = (h - spanR * scale) / 2;

      const toXY = (p) => ({
        x: offsetX + (p.c - minC) * scale,
        y: offsetY + (p.r - minR) * scale
      });

      ctx.beginPath();
      points.forEach((p, idx) => {
        const { x, y } = toXY(p);
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.strokeStyle = "#888888";
      ctx.lineWidth = 3;
      ctx.stroke();

      points.forEach((p, idx) => {
        const { x, y } = toXY(p);
        ctx.beginPath();
        ctx.arc(x, y, idx === 0 || idx === points.length - 1 ? 6 : 3.5, 0, Math.PI * 2);
        ctx.fillStyle = idx === 0 ? "#2ecc71" : (idx === points.length - 1 ? "#2ea6ff" : "#ffffff");
        ctx.fill();
      });
    };

    const renderDots = (total, currentIdx, isShowing) => {
      dotsEl.innerHTML = "";
      for (let i = 0; i < total; i++) {
        const d = document.createElement("div");
        d.className = "mm-dot";
        if (i < currentIdx) d.classList.add("done");
        else if (i === currentIdx && (isShowing || state === "EXITING")) d.classList.add("curr");
        dotsEl.appendChild(d);
      }
    };

    let currentRoutePoints = [];

    const startRound = () => {
      clearAllTimers();
      reviewBox.style.display = "none";
      const routeLen = Math.min(14, 2 + level); // уровень 1 = 3 колена, растёт до 14
      levelEl.textContent = `${level} (${routeLen})`;

      const route = buildMazeRoute(routeLen);
      if (!route) return;

      entryCommands = route.entry;
      expectedExit = route.exit;
      currentRoutePoints = route.points;
      exitStepIdx = 0;
      state = "SHOWING";
      setControlsEnabled(false);
      startBtn.style.display = "none";
      statusEl.textContent = "Ведущий заводит в лабиринт — запоминайте повороты!";

      const stepMs = 950;
      entryCommands.forEach((cmdKey, idx) => {
        schedule(() => {
          if (hub.activeGameId !== "mind_maze" || state !== "SHOWING") return;
          const cmdObj = COMMANDS.find((c) => c.key === cmdKey);
          badgeEl.textContent = `Вход: шаг ${idx + 1} из ${entryCommands.length}`;
          cmdEl.style.color = "#2ea6ff";
          cmdEl.textContent = cmdObj ? cmdObj.label : cmdKey;
          renderDots(entryCommands.length, idx, true);
          hub.haptic("impact", "light");
        }, idx * stepMs + 250);
      });

      schedule(() => {
        if (hub.activeGameId !== "mind_maze" || state !== "SHOWING") return;
        state = "EXITING";
        exitStepIdx = 0;
        badgeEl.textContent = "Разворот на 180°!";
        cmdEl.style.color = "#2ecc71";
        cmdEl.textContent = "🔄 Выходим обратно";
        statusEl.textContent = `Развернитесь на 180° и выйдите из лабиринта (${expectedExit.length} шагов)`;
        renderDots(expectedExit.length, 0, false);
        setControlsEnabled(true);
        hub.haptic("impact", "medium");
      }, entryCommands.length * stepMs + 450);
    };

    const handleExitChoice = (chosenKey) => {
      if (state !== "EXITING") return;
      const rightKey = expectedExit[exitStepIdx];

      if (chosenKey === rightKey) {
        const chosenObj = COMMANDS.find((c) => c.key === chosenKey);
        exitStepIdx++;
        hub.haptic("impact", "light");
        cmdEl.style.color = "#2ecc71";
        cmdEl.textContent = chosenObj ? chosenObj.label : chosenKey;
        badgeEl.textContent = `Выход: шаг ${exitStepIdx} из ${expectedExit.length}`;
        renderDots(expectedExit.length, exitStepIdx, false);

        if (exitStepIdx === expectedExit.length) {
          const gained = entryCommands.length * 15;
          score += gained;
          scoreEl.textContent = String(score);
          hub.saveScore("mind_maze", score);
          hub.haptic("notification", "success");

          state = "DONE";
          setControlsEnabled(false);
          badgeEl.textContent = "Выход найден!";
          cmdEl.textContent = `✅ +${gained} очков`;
          statusEl.textContent = `Лабиринт из ${entryCommands.length} колен пройден! Готовы усложнить?`;
          drawRouteSchema(currentRoutePoints);
          level++;
          startBtn.textContent = `▶ Уровень ${level} (${Math.min(14, 2 + level)} колен)`;
          startBtn.style.display = "block";
        }
      } else {
        const rightObj = COMMANDS.find((c) => c.key === rightKey);
        state = "DONE";
        setControlsEnabled(false);
        hub.saveScore("mind_maze", score);
        hub.haptic("notification", "error");
        badgeEl.textContent = `Сбой на шаге ${exitStepIdx + 1}`;
        cmdEl.style.color = "#ff4d4d";
        cmdEl.textContent = `Нужно: ${rightObj ? rightObj.short : rightKey}`;
        statusEl.textContent = `Потеряли нить маршрута! Итог: ${score} очков`;
        drawRouteSchema(currentRoutePoints);
        level = 1;
        startBtn.textContent = "🔄 Начать заново";
        startBtn.style.display = "block";
      }
    };

    cmdBtns.forEach((btn) => {
      btn.onclick = () => handleExitChoice(btn.dataset.cmd);
    });

    startBtn.onclick = startRound;
  },

  unmount() {
    for (const id of this.timers) clearTimeout(id);
    this.timers = [];
  }
});
