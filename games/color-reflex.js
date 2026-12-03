GameHub.register({
  id: "color_reflex",
  icon: "🎨",
  title: "Цветной рефлекс",
  desc: "Жми по цвету чернил или смыслу слова за 20 секунд",
  timerId: null,

  mount(container, hub) {
    const COLORS = [
      { key: "red", label: "КРАСНЫЙ", hex: "#ff4d4d" },
      { key: "blue", label: "СИНИЙ", hex: "#2ea6ff" },
      { key: "green", label: "ЗЕЛЁНЫЙ", hex: "#2ecc71" },
      { key: "yellow", label: "ЖЁЛТЫЙ", hex: "#f1c40f" }
    ];

    container.innerHTML = `
      <style>
        .cr-wrap { width:100%; max-width:420px; margin:0 auto; padding:12px 16px 28px; display:flex; flex-direction:column; gap:14px; flex-grow:1; justify-content:space-between; }
        .cr-stats { display:grid; grid-template-columns:repeat(3, 1fr); gap:8px; }
        .cr-stat { background:var(--tg-theme-secondary-bg-color, #1e1e1e); border-radius:12px; padding:10px; text-align:center; }
        .cr-stat-label { font-size:11px; color:var(--tg-theme-hint-color, #999999); margin-bottom:2px; }
        .cr-stat-val { font-size:18px; font-weight:800; }
        .cr-stage { background:var(--tg-theme-secondary-bg-color, #1e1e1e); border-radius:18px; padding:24px 16px; min-height:190px; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:10px; text-align:center; }
        .cr-rule { font-size:13px; font-weight:700; padding:5px 12px; border-radius:999px; background:rgba(255,255,255,0.08); }
        .cr-word { font-size:36px; font-weight:900; letter-spacing:1px; }
        .cr-sub { font-size:13px; color:var(--tg-theme-hint-color, #999999); }
        .cr-pad { display:grid; grid-template-columns:1fr 1fr; gap:10px; }
        .cr-btn { height:56px; border:none; border-radius:14px; font-size:15px; font-weight:800; color:#111111; cursor:pointer; transition:transform 0.06s ease; }
        .cr-btn:active { transform:scale(0.95); }
        .cr-btn:disabled { opacity:0.4; cursor:default; }
        .cr-start-btn { width:100%; padding:14px; border:none; border-radius:14px; font-size:16px; font-weight:800; cursor:pointer; background:var(--tg-theme-button-color, #2ea6ff); color:var(--tg-theme-button-text-color, #ffffff); }
      </style>
      <div class="cr-wrap">
        <div class="cr-stats">
          <div class="cr-stat">
            <div class="cr-stat-label">Время</div>
            <div class="cr-stat-val" id="cr-time">20.0с</div>
          </div>
          <div class="cr-stat">
            <div class="cr-stat-label">Очки</div>
            <div class="cr-stat-val" id="cr-score">0</div>
          </div>
          <div class="cr-stat">
            <div class="cr-stat-label">Серия</div>
            <div class="cr-stat-val" id="cr-streak">0</div>
          </div>
        </div>

        <div class="cr-stage">
          <div class="cr-rule" id="cr-rule">Готов к разминке?</div>
          <div class="cr-word" id="cr-word">ЦВЕТ</div>
          <div class="cr-sub" id="cr-sub">Нажми «Старт», чтобы начать 20-секундный раунд</div>
        </div>

        <div class="cr-pad" id="cr-pad"></div>

        <button class="cr-start-btn" id="cr-start">▶ Старт</button>
      </div>
    `;

    let state = "IDLE"; // IDLE | PLAYING | DONE
    let score = 0;
    let streak = 0;
    let roundNum = 0;
    let askInkColor = true; // true = цвет текста, false = смысл слова
    let expectedKey = "red";

    const timeEl = container.querySelector("#cr-time");
    const scoreEl = container.querySelector("#cr-score");
    const streakEl = container.querySelector("#cr-streak");
    const ruleEl = container.querySelector("#cr-rule");
    const wordEl = container.querySelector("#cr-word");
    const subEl = container.querySelector("#cr-sub");
    const padEl = container.querySelector("#cr-pad");
    const startBtn = container.querySelector("#cr-start");

    const pickRandom = (arr) => arr[Math.floor(Math.random() * arr.length)];

    const nextStimulus = () => {
      roundNum++;
      // Каждые 4 раунда правило может переключиться
      if (roundNum % 4 === 1) {
        askInkColor = Math.random() < 0.65;
      }

      const wordObj = pickRandom(COLORS);
      // В 70% случаев делаем конфликт слова и цвета чернил
      let inkObj = wordObj;
      if (Math.random() < 0.7) {
        const others = COLORS.filter((c) => c.key !== wordObj.key);
        inkObj = pickRandom(others);
      }

      expectedKey = askInkColor ? inkObj.key : wordObj.key;
      ruleEl.textContent = askInkColor ? "🎯 Выбери ЦВЕТ ТЕКСТА" : "📖 Выбери СМЫСЛ СЛОВА";
      wordEl.textContent = wordObj.label;
      wordEl.style.color = inkObj.hex;
      subEl.textContent = askInkColor ? "Не читай слово, смотри на цвет" : "Не смотри на цвет, читай слово";
    };

    const setButtonsDisabled = (disabled) => {
      padEl.querySelectorAll("button").forEach((b) => {
        b.disabled = disabled;
      });
    };

    COLORS.forEach((c) => {
      const btn = document.createElement("button");
      btn.className = "cr-btn";
      btn.style.backgroundColor = c.hex;
      btn.textContent = c.label;
      btn.disabled = true;
      btn.onclick = () => {
        if (state !== "PLAYING") return;
        if (c.key === expectedKey) {
          streak++;
          const gain = 10 + Math.min(20, (streak - 1) * 2);
          score += gain;
          scoreEl.textContent = score;
          streakEl.textContent = streak;
          hub.haptic("impact", "light");
          nextStimulus();
        } else {
          streak = 0;
          score = Math.max(0, score - 5);
          scoreEl.textContent = score;
          streakEl.textContent = streak;
          hub.haptic("notification", "error");
          nextStimulus();
        }
      };
      padEl.appendChild(btn);
    });

    const startRound = () => {
      clearInterval(this.timerId);
      state = "PLAYING";
      score = 0;
      streak = 0;
      roundNum = 0;
      scoreEl.textContent = "0";
      streakEl.textContent = "0";
      timeEl.textContent = "20.0с";
      startBtn.style.display = "none";
      setButtonsDisabled(false);
      hub.haptic("impact", "medium");
      nextStimulus();

      const startTs = performance.now();
      this.timerId = setInterval(() => {
        const left = Math.max(0, 20 - (performance.now() - startTs) / 1000);
        timeEl.textContent = left.toFixed(1) + "с";
        if (left <= 0) {
          clearInterval(this.timerId);
          state = "DONE";
          setButtonsDisabled(true);
          ruleEl.textContent = "Раунд окончен";
          wordEl.style.color = "var(--tg-theme-text-color, #ffffff)";
          wordEl.textContent = `${score} очков`;
          subEl.textContent = "Нажми «Сыграть снова», чтобы побить рекорд";
          startBtn.textContent = "🔄 Сыграть снова";
          startBtn.style.display = "block";
          hub.saveScore("color_reflex", score);
          hub.haptic("notification", "success");
        }
      }, 50);
    };

    startBtn.onclick = startRound;
  },

  unmount() {
    clearInterval(this.timerId);
  }
});
