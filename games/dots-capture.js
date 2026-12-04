GameHub.register({
  id: "dots_capture",
  icon: "🔵",
  title: "Точки",
  desc: "Окружай точки противника по прямой и диагонали на сетке 10×10",
  botTimer: null,
  pollTimer: null,

  mount(container, hub, invitedMatchCode = null) {
    const GRID = 10;

    container.innerHTML = `
      <style>
        .dc-wrap { width:100%; max-width:420px; margin:0 auto; padding:0 14px 28px; display:flex; flex-direction:column; gap:12px; }
        .dc-mode-switch { display:grid; grid-template-columns:1fr 1fr; gap:8px; }
        .dc-mode-btn { padding:10px; border-radius:12px; border:1px solid rgba(150,150,150,0.25); background:var(--tg-theme-secondary-bg-color, #1e1e1e); color:var(--tg-theme-text-color, #ffffff); font-size:14px; font-weight:600; cursor:pointer; }
        .dc-mode-btn.active { background:var(--tg-theme-button-color, #2ea6ff); color:var(--tg-theme-button-text-color, #ffffff); border-color:transparent; }
        .dc-scoreboard { display:grid; grid-template-columns:1fr 1fr; gap:8px; }
        .dc-score-card { background:var(--tg-theme-secondary-bg-color, #1e1e1e); border-radius:12px; padding:10px 12px; display:flex; justify-content:space-between; align-items:center; font-size:14px; font-weight:700; }
        .dc-score-num { font-size:20px; font-weight:800; }
        .dc-status { background:var(--tg-theme-secondary-bg-color, #1e1e1e); border-radius:14px; padding:10px 14px; font-size:14px; font-weight:600; color:#2ecc71; text-align:center; line-height:1.35; }
        .dc-board-box { background:rgba(255,255,255,0.04); border-radius:16px; padding:14px; display:flex; justify-content:center; align-items:center; }
        .dc-grid { position:relative; width:300px; height:300px; touch-action:none; }
        .dc-cell-line { position:absolute; border:1px solid rgba(160, 160, 160, 0.14); pointer-events:none; }
        .dc-svg { position:absolute; inset:0; width:300px; height:300px; pointer-events:none; z-index:2; }
        .dc-zone { position:absolute; border-radius:50%; transform:translate(-50%, -50%); pointer-events:none; z-index:1; }
        .dc-zone.p1 { background:rgba(46, 166, 255, 0.22); }
        .dc-zone.p2 { background:rgba(231, 76, 60, 0.22); }
        .dc-node { position:absolute; width:26px; height:26px; transform:translate(-50%, -50%); display:flex; align-items:center; justify-content:center; cursor:pointer; z-index:3; }
        .dc-dot { border-radius:50%; transition:transform 0.12s ease; }
        .dc-dot.empty { width:6px; height:6px; background:rgba(170, 170, 170, 0.35); }
        .dc-dot.p1 { width:12px; height:12px; background:#2ea6ff; box-shadow:0 0 8px rgba(46, 166, 255, 0.65); }
        .dc-dot.p2 { width:12px; height:12px; background:#ff6b6b; box-shadow:0 0 8px rgba(255, 107, 107, 0.65); }
        .dc-dot.captured { opacity:0.65; transform:scale(0.85); }
        .dc-actions { display:grid; grid-template-columns:1fr 1fr; gap:8px; }
        .dc-btn { padding:11px; border-radius:12px; border:none; font-size:14px; font-weight:700; cursor:pointer; background:var(--tg-theme-button-color, #2ea6ff); color:var(--tg-theme-button-text-color, #ffffff); }
        .dc-btn.secondary { background:var(--tg-theme-secondary-bg-color, #2a2a2a); color:var(--tg-theme-text-color, #ffffff); }
        .dc-btn.invite { grid-column:span 2; background:#2ecc71; color:#0b1f12; }
      </style>
      <div class="dc-wrap">
        <div class="dc-mode-switch">
          <button id="dc-mode-bot" class="dc-mode-btn active">🤖 Против бота</button>
          <button id="dc-mode-pvp" class="dc-mode-btn">👥 Против друга</button>
        </div>

        <div class="dc-scoreboard">
          <div class="dc-score-card" style="border-left:4px solid #2ea6ff;">
            <span id="dc-p1-name">Вы</span>
            <span class="dc-score-num" id="dc-p1-score">0</span>
          </div>
          <div class="dc-score-card" style="border-left:4px solid #ff6b6b;">
            <span id="dc-p2-name">Бот</span>
            <span class="dc-score-num" id="dc-p2-score">0</span>
          </div>
        </div>

        <div class="dc-status" id="dc-status">Загрузка...</div>

        <div class="dc-board-box">
          <div class="dc-grid" id="dc-grid"></div>
        </div>

        <div class="dc-actions">
          <button class="dc-btn invite" id="dc-invite" style="display:none;">📩 Пригласить друга в этот матч</button>
          <button class="dc-btn" id="dc-finish-now">🏁 Завершить партию</button>
          <button class="dc-btn secondary" id="dc-new">🔄 Новая игра</button>
        </div>
      </div>
    `;

    const { SUPABASE_URL, SUPABASE_ANON_KEY, BOT_USERNAME, APP_SHORT_NAME } = hub.config;
    const playerId = hub.player.id;
    const userName = hub.player.name;

    const makeGrid = (fill = 0) => Array.from({ length: GRID }, () => Array(GRID).fill(fill));

    let mode = "bot";
    let points = makeGrid(0);
    let captured = makeGrid(0);
    let scores = { p1: 0, p2: 0 };
    let currentTurn = "p1";
    let finished = false;
    let statusText = "";
    let match = null;

    const inBounds = (r, c) => r >= 0 && r < GRID && c >= 0 && c < GRID;

    // 4 ортогональных направления для заливки ("вода" не проходит сквозь диагональную стенку!)
    const DIRS4 = [
      [-1, 0], [1, 0], [0, -1], [0, 1]
    ];

    // 8 направлений (прямые + диагонали) для соединения точек контура на рисунке
    const DIRS8 = [
      [-1, -1], [-1, 0], [-1, 1],
      [0, -1],           [0, 1],
      [1, -1],  [1, 0],  [1, 1]
    ];

    // Поиск новых окружённых областей для игрока owner ("p1" или "p2")
    const captureSurroundedForOwner = (owner) => {
      const enemy = owner === "p1" ? "p2" : "p1";
      const visited = makeGrid(0);
      let newlyCaptured = 0;

      for (let r = 0; r < GRID; r++) {
        for (let c = 0; c < GRID; c++) {
          // Стеной служат активные (не захваченные врагом) точки игрока owner
          const isOwnerWall = points[r][c] === owner && captured[r][c] !== enemy;
          if (isOwnerWall || captured[r][c] === owner || visited[r][c]) continue;

          const queue = [[r, c]];
          visited[r][c] = 1;
          const region = [];
          let touchesBorder = false;

          while (queue.length) {
            const [cr, cc] = queue.shift();
            region.push([cr, cc]);

            if (cr === 0 || cr === GRID - 1 || cc === 0 || cc === GRID - 1) {
              touchesBorder = true;
            }

            // Идём строго по 4 сторонам: диагональная цепочка точек owner полностью запирает область!
            for (const [dr, dc] of DIRS4) {
              const nr = cr + dr;
              const nc = cc + dc;
              if (!inBounds(nr, nc)) continue;
              const isWall = points[nr][nc] === owner && captured[nr][nc] !== enemy;
              if (isWall) continue;
              if (!visited[nr][nc]) {
                visited[nr][nc] = 1;
                queue.push([nr, nc]);
              }
            }
          }

          if (!touchesBorder && region.length > 0) {
            const hasEnemyPoint = region.some(([rr, rc]) => points[rr][rc] === enemy && captured[rr][rc] !== owner);
            if (hasEnemyPoint) {
              for (const [rr, rc] of region) {
                if (captured[rr][rc] !== owner) {
                  captured[rr][rc] = owner;
                  if (points[rr][rc] === enemy) {
                    newlyCaptured++;
                  }
                }
              }
            }
          }
        }
      }

      if (newlyCaptured > 0) {
        scores[owner] += newlyCaptured;
      }
      return newlyCaptured;
    };

    const isBoardFull = () => {
      for (let r = 0; r < GRID; r++) {
        for (let c = 0; c < GRID; c++) {
          if (points[r][c] === 0 && captured[r][c] === 0) return false;
        }
      }
      return true;
    };

    const canPlayerActNow = () => {
      if (finished) return false;
      if (mode === "bot") return currentTurn === "p1";
      if (!match || match.status !== "active") return false;
      const myRole = match.creator_tg_id === playerId ? "p1" : "p2";
      return match.turn_tg_id === playerId && currentTurn === myRole;
    };

    // Отрисовка линий, соединяющих точки контура (включая диагонали) вокруг захваченной территории
    const buildContourLinesSvg = (step) => {
      const svgNS = "http://www.w3.org/2000/svg";
      const svg = document.createElementNS(svgNS, "svg");
      svg.setAttribute("class", "dc-svg");
      svg.setAttribute("viewBox", "0 0 300 300");

      const drawnEdges = new Set();

      for (const owner of ["p1", "p2"]) {
        const enemy = owner === "p1" ? "p2" : "p1";
        const color = owner === "p1" ? "#2ea6ff" : "#ff6b6b";

        // Собираем все точки owner, которые граничат с захваченной им областью
        const borderDots = [];
        const borderSet = new Set();

        for (let r = 0; r < GRID; r++) {
          for (let c = 0; c < GRID; c++) {
            if (points[r][c] !== owner || captured[r][c] === enemy) continue;
            let touchesCaptured = false;
            for (const [dr, dc] of DIRS4) {
              const nr = r + dr;
              const nc = c + dc;
              if (inBounds(nr, nc) && captured[nr][nc] === owner) {
                touchesCaptured = true;
                break;
              }
            }
            if (touchesCaptured) {
              borderDots.push([r, c]);
              borderSet.add(`${r},${c}`);
            }
          }
        }

        // Соединяем соседние точки контура по 8 направлениям (прямым и диагональным)
        for (const [r, c] of borderDots) {
          for (const [dr, dc] of DIRS8) {
            const nr = r + dr;
            const nc = c + dc;
            if (!borderSet.has(`${nr},${nc}`)) continue;

            // Чтобы не рисовать лишние диагонали внутри квадрата 2x2 из 4 точек, проверяем общую захваченную зону
            if (dr !== 0 && dc !== 0) {
              const side1Captured = captured[r + dr][c] === owner;
              const side2Captured = captured[r][c + dc] === owner;
              if (side1Captured === side2Captured) continue;
            }

            const key1 = `${owner}:${r},${c}-${nr},${nc}`;
            const key2 = `${owner}:${nr},${nc}-${r},${c}`;
            if (drawnEdges.has(key1) || drawnEdges.has(key2)) continue;
            drawnEdges.add(key1);

            const line = document.createElementNS(svgNS, "line");
            line.setAttribute("x1", String(c * step));
            line.setAttribute("y1", String(r * step));
            line.setAttribute("x2", String(nc * step));
            line.setAttribute("y2", String(nr * step));
            line.setAttribute("stroke", color);
            line.setAttribute("stroke-width", "2.6");
            line.setAttribute("stroke-linecap", "round");
            svg.appendChild(line);
          }
        }
      }

      return svg;
    };

    const renderBoard = () => {
      const gridEl = container.querySelector("#dc-grid");
      gridEl.innerHTML = "";
      const sizePx = 300;
      const step = sizePx / (GRID - 1);

      // Сетка линий тетради
      for (let r = 0; r < GRID - 1; r++) {
        for (let c = 0; c < GRID - 1; c++) {
          const lineCell = document.createElement("div");
          lineCell.className = "dc-cell-line";
          lineCell.style.left = (c * step) + "px";
          lineCell.style.top = (r * step) + "px";
          lineCell.style.width = step + "px";
          lineCell.style.height = step + "px";
          gridEl.appendChild(lineCell);
        }
      }

      // Линии контуров (включая диагонали)
      gridEl.appendChild(buildContourLinesSvg(step));

      // Подсветка захваченных узлов
      for (let r = 0; r < GRID; r++) {
        for (let c = 0; c < GRID; c++) {
          if (captured[r][c]) {
            const zone = document.createElement("div");
            zone.className = `dc-zone ${captured[r][c]}`;
            zone.style.left = (c * step) + "px";
            zone.style.top = (r * step) + "px";
            zone.style.width = (step * 0.72) + "px";
            zone.style.height = (step * 0.72) + "px";
            gridEl.appendChild(zone);
          }
        }
      }

      const clickable = canPlayerActNow();

      // Узлы пересечений
      for (let r = 0; r < GRID; r++) {
        for (let c = 0; c < GRID; c++) {
          const node = document.createElement("div");
          node.className = "dc-node";
          node.style.left = (c * step) + "px";
          node.style.top = (r * step) + "px";

          const dot = document.createElement("div");
          const owner = points[r][c];
          dot.className = "dc-dot " + (owner ? owner : "empty");
          if (owner && captured[r][c] && captured[r][c] !== owner) {
            dot.classList.add("captured");
          }
          node.appendChild(dot);

          if (clickable && owner === 0 && captured[r][c] === 0) {
            node.onclick = () => handleHumanMove(r, c);
          }
          gridEl.appendChild(node);
        }
      }
    };

    const renderUI = () => {
      container.querySelector("#dc-mode-bot").classList.toggle("active", mode === "bot");
      container.querySelector("#dc-mode-pvp").classList.toggle("active", mode === "pvp");

      if (mode === "bot") {
        container.querySelector("#dc-p1-name").textContent = "Вы (🔵)";
        container.querySelector("#dc-p2-name").textContent = "Бот (🔴)";
      } else {
        container.querySelector("#dc-p1-name").textContent = `${match?.creator_name || "Игрок 1"} (🔵)`;
        container.querySelector("#dc-p2-name").textContent = `${match?.opponent_name || "Игрок 2"} (🔴)`;
      }

      container.querySelector("#dc-p1-score").textContent = scores.p1;
      container.querySelector("#dc-p2-score").textContent = scores.p2;
      container.querySelector("#dc-status").textContent = statusText;
      container.querySelector("#dc-invite").style.display = (mode === "pvp" && match?.match_code) ? "block" : "none";
      renderBoard();
    };

    const finishMatch = () => {
      if (finished) return;
      finished = true;

      if (mode === "bot") {
        if (scores.p1 > scores.p2) {
          const pts = scores.p1 * 15 + (scores.p1 - scores.p2) * 10;
          statusText = `🏆 Победа ${scores.p1}:${scores.p2}! +${pts} к рекорду`;
          hub.saveScore("dots_capture", pts);
          hub.haptic("notification", "success");
        } else if (scores.p1 === scores.p2) {
          statusText = `Ничья ${scores.p1}:${scores.p2}!`;
          hub.haptic("impact", "medium");
        } else {
          statusText = `Бот впереди ${scores.p2}:${scores.p1}. Попробуем ещё раз?`;
          hub.haptic("notification", "error");
        }
      } else if (match) {
        const myRole = match.creator_tg_id === playerId ? "p1" : "p2";
        const oppRole = myRole === "p1" ? "p2" : "p1";
        match.status = "finished";
        if (scores[myRole] > scores[oppRole]) {
          match.winner_tg_id = playerId;
          const pts = scores[myRole] * 18 + 25;
          statusText = `🏆 Вы победили ${scores[myRole]}:${scores[oppRole]}! +${pts} к рекорду`;
          hub.saveScore("dots_capture", pts);
          hub.haptic("notification", "success");
        } else if (scores[myRole] === scores[oppRole]) {
          statusText = `Ничья ${scores.p1}:${scores.p2}!`;
          hub.haptic("impact", "medium");
        } else {
          match.winner_tg_id = myRole === "p1" ? match.opponent_tg_id : match.creator_tg_id;
          statusText = `Победил соперник (${scores[oppRole]}:${scores[myRole]})`;
          hub.haptic("notification", "error");
        }
      }
      renderUI();
    };

    const pickBotPoint = () => {
      const candidates = [];
      for (let r = 0; r < GRID; r++) {
        for (let c = 0; c < GRID; c++) {
          if (points[r][c] !== 0 || captured[r][c] !== 0) continue;

          // Проверяем, замыкает ли этот ход сразу захват
          points[r][c] = "p2";
          const savedCaptured = captured.map((row) => [...row]);
          const savedScores = { ...scores };
          const instantCap = captureSurroundedForOwner("p2");
          points[r][c] = 0;
          captured = savedCaptured;
          scores = savedScores;

          if (instantCap > 0) {
            return [r, c];
          }

          let nearAny = false;
          let nearPlayer = false;
          for (const [dr, dc] of DIRS8) {
            const nr = r + dr;
            const nc = c + dc;
            if (inBounds(nr, nc) && points[nr][nc] !== 0) {
              nearAny = true;
              if (points[nr][nc] === "p1") nearPlayer = true;
            }
          }

          let weight = 1;
          if (nearPlayer) weight += 5;
          else if (nearAny) weight += 2;
          if (r > 1 && r < GRID - 2 && c > 1 && c < GRID - 2) weight += 1;

          candidates.push({ r, c, weight });
        }
      }

      if (!candidates.length) return null;
      const totalW = candidates.reduce((acc, item) => acc + item.weight, 0);
      let roll = Math.random() * totalW;
      for (const item of candidates) {
        roll -= item.weight;
        if (roll <= 0) return [item.r, item.c];
      }
      return [candidates[0].r, candidates[0].c];
    };

    const runBotTurn = () => {
      if (hub.activeGameId !== "dots_capture" || mode !== "bot" || finished || currentTurn !== "p2") return;
      const move = pickBotPoint();
      if (!move) {
        finishMatch();
        return;
      }

      const [r, c] = move;
      points[r][c] = "p2";
      const cap = captureSurroundedForOwner("p2");

      if (isBoardFull()) {
        finishMatch();
        return;
      }

      currentTurn = "p1";
      statusText = cap > 0
        ? `Бот окружил точек: +${cap}! Ваш ход (🔵)`
        : "Ваш ход (🔵) — соединяйте точки по прямой и диагонали";
      renderUI();
    };

    // --- SUPABASE PVP ---
    const fetchMatch = async (code) => {
      if (!SUPABASE_URL.startsWith("http")) return null;
      const res = await fetch(
        `${SUPABASE_URL}/rest/v1/dc_matches?match_code=eq.${encodeURIComponent(code)}&select=*`,
        { headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` } }
      );
      const rows = await res.json();
      return Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
    };

    const upsertMatch = async (m) => {
      if (!SUPABASE_URL.startsWith("http")) return;
      m.updated_at = new Date().toISOString();
      await fetch(`${SUPABASE_URL}/rest/v1/dc_matches?on_conflict=match_code`, {
        method: "POST",
        headers: {
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
          "Content-Type": "application/json",
          Prefer: "resolution=merge-duplicates"
        },
        body: JSON.stringify(m)
      });
    };

    const applyMatchState = (m) => {
      match = m;
      if (!m) return;

      const isCreator = m.creator_tg_id === playerId;
      if (!isCreator && !m.opponent_tg_id) {
        m.opponent_tg_id = playerId;
        m.opponent_name = userName;
        if (m.status === "waiting") m.status = "active";
        upsertMatch(m);
      }

      points = m.points;
      captured = m.captured;
      scores = m.scores || { p1: 0, p2: 0 };
      finished = m.status === "finished";
      currentTurn = m.turn_tg_id === m.creator_tg_id ? "p1" : "p2";

      if (finished) {
        const myRole = isCreator ? "p1" : "p2";
        const oppRole = myRole === "p1" ? "p2" : "p1";
        if (scores[myRole] > scores[oppRole]) {
          statusText = `🏆 Вы победили ${scores[myRole]}:${scores[oppRole]}!`;
        } else if (scores[myRole] === scores[oppRole]) {
          statusText = `Ничья ${scores.p1}:${scores.p2}!`;
        } else {
          statusText = `Победил соперник (${scores[oppRole]}:${scores[myRole]})`;
        }
      } else if (m.status === "waiting" || !m.opponent_tg_id) {
        statusText = `Матч ${m.match_code}: ждём друга. Нажмите «Пригласить друга»`;
      } else if (m.turn_tg_id === playerId) {
        statusText = `Ваш ход (${isCreator ? "🔵" : "🔴"}) — поставьте точку`;
      } else {
        const oppName = isCreator ? (m.opponent_name || "Соперник") : m.creator_name;
        statusText = `Ход соперника (${oppName}) — ждём...`;
      }

      renderUI();
    };

    const startPolling = () => {
      clearInterval(this.pollTimer);
      this.pollTimer = setInterval(async () => {
        if (hub.activeGameId !== "dots_capture" || mode !== "pvp" || !match?.match_code) return;
        const fresh = await fetchMatch(match.match_code);
        if (fresh && JSON.stringify(fresh) !== JSON.stringify(match)) {
          applyMatchState(fresh);
        }
      }, 3000);
    };

    const handleHumanMove = async (r, c) => {
      if (!canPlayerActNow() || points[r][c] !== 0 || captured[r][c] !== 0) return;

      if (mode === "bot") {
        points[r][c] = "p1";
        const cap = captureSurroundedForOwner("p1");
        hub.haptic("impact", cap > 0 ? "medium" : "light");

        if (isBoardFull()) {
          finishMatch();
          return;
        }

        currentTurn = "p2";
        statusText = cap > 0
          ? `💥 Окружено точек: +${cap}! Ход бота...`
          : "Ход бота (🔴)...";
        renderUI();
        this.botTimer = setTimeout(runBotTurn, 420);
        return;
      }

      if (!match) return;
      const isCreator = match.creator_tg_id === playerId;
      const myRole = isCreator ? "p1" : "p2";

      points[r][c] = myRole;
      captureSurroundedForOwner(myRole);
      hub.haptic("impact", "light");

      match.points = points;
      match.captured = captured;
      match.scores = scores;

      if (isBoardFull()) {
        match.status = "finished";
        const oppRole = myRole === "p1" ? "p2" : "p1";
        if (scores[myRole] > scores[oppRole]) {
          match.winner_tg_id = playerId;
          hub.saveScore("dots_capture", scores[myRole] * 18 + 25);
        } else if (scores[oppRole] > scores[myRole]) {
          match.winner_tg_id = isCreator ? match.opponent_tg_id : match.creator_tg_id;
        }
      } else {
        match.turn_tg_id = isCreator ? match.opponent_tg_id : match.creator_tg_id;
      }

      await upsertMatch(match);
      applyMatchState(match);
    };

    const startBotMode = () => {
      clearTimeout(this.botTimer);
      clearInterval(this.pollTimer);
      mode = "bot";
      match = null;
      points = makeGrid(0);
      captured = makeGrid(0);
      scores = { p1: 0, p2: 0 };
      currentTurn = "p1";
      finished = false;
      statusText = "Ваш ход (🔵) — точки соединяются и по прямой, и по диагонали";
      renderUI();
    };

    const startPvpMode = async () => {
      clearTimeout(this.botTimer);
      clearInterval(this.pollTimer);
      mode = "pvp";
      points = makeGrid(0);
      captured = makeGrid(0);
      scores = { p1: 0, p2: 0 };
      currentTurn = "p1";
      finished = false;

      const code = Math.random().toString(36).slice(2, 8);
      const created = {
        match_code: code,
        creator_tg_id: playerId,
        creator_name: userName,
        opponent_tg_id: null,
        opponent_name: null,
        points: points,
        captured: captured,
        scores: scores,
        turn_tg_id: playerId,
        status: "waiting",
        winner_tg_id: null
      };
      statusText = "Создаём матч...";
      renderUI();
      await upsertMatch(created);
      applyMatchState(created);
      startPolling();
    };

    container.querySelector("#dc-mode-bot").onclick = startBotMode;
    container.querySelector("#dc-mode-pvp").onclick = startPvpMode;
    container.querySelector("#dc-finish-now").onclick = async () => {
      if (finished) return;
      if (mode === "pvp" && match) {
        const isCreator = match.creator_tg_id === playerId;
        const myRole = isCreator ? "p1" : "p2";
        const oppRole = myRole === "p1" ? "p2" : "p1";
        match.status = "finished";
        if (scores[myRole] > scores[oppRole]) {
          match.winner_tg_id = playerId;
          hub.saveScore("dots_capture", scores[myRole] * 18 + 25);
        } else if (scores[oppRole] > scores[myRole]) {
          match.winner_tg_id = isCreator ? match.opponent_tg_id : match.creator_tg_id;
        }
        await upsertMatch(match);
      }
      finishMatch();
    };
    container.querySelector("#dc-new").onclick = () => {
      if (mode === "bot") startBotMode();
      else startPvpMode();
    };
    container.querySelector("#dc-invite").onclick = () => {
      if (!match?.match_code) return;
      const appLink = `https://t.me/${BOT_USERNAME}/${APP_SHORT_NAME}?startapp=${encodeURIComponent("dc_" + match.match_code)}`;
      const shareUrl = `https://t.me/share/url?url=${encodeURIComponent(appLink)}&text=${encodeURIComponent("Го в «Точки»! Заходи по ссылке:")}`;
      if (hub.tg?.openTelegramLink) hub.tg.openTelegramLink(shareUrl);
      else prompt("Скопируйте ссылку и отправьте другу:", appLink);
    };

    if (invitedMatchCode) {
      mode = "pvp";
      statusText = "Подключаемся к матчу...";
      renderUI();
      fetchMatch(invitedMatchCode).then((found) => {
        if (!found) {
          startBotMode();
          statusText = "Матч не найден — открыт режим против бота";
          renderUI();
          return;
        }
        applyMatchState(found);
        startPolling();
      });
    } else {
      startBotMode();
    }
  },

  unmount() {
    clearTimeout(this.botTimer);
    clearInterval(this.pollTimer);
  }
});
