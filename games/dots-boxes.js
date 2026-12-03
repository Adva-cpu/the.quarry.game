GameHub.register({
  id: "dots_boxes",
  icon: "🟦",
  title: "Палочки и квадраты",
  desc: "Соединяй точки и захватывай квадраты против бота или друга",
  botTimer: null,
  pollTimer: null,

  mount(container, hub, invitedMatchCode = null) {
    // Сетка точек 5x5 -> поле 4x4 квадратов
    const DOTS = 5;
    const BOXES = DOTS - 1;

    container.innerHTML = `
      <style>
        .db-wrap { width:100%; max-width:420px; margin:0 auto; padding:0 14px 28px; display:flex; flex-direction:column; gap:12px; }
        .db-mode-switch { display:grid; grid-template-columns:1fr 1fr; gap:8px; }
        .db-mode-btn { padding:10px; border-radius:12px; border:1px solid rgba(150,150,150,0.25); background:var(--tg-theme-secondary-bg-color, #1e1e1e); color:var(--tg-theme-text-color, #ffffff); font-size:14px; font-weight:600; cursor:pointer; }
        .db-mode-btn.active { background:var(--tg-theme-button-color, #2ea6ff); color:var(--tg-theme-button-text-color, #ffffff); border-color:transparent; }
        .db-scoreboard { display:grid; grid-template-columns:1fr 1fr; gap:8px; }
        .db-score-card { background:var(--tg-theme-secondary-bg-color, #1e1e1e); border-radius:12px; padding:10px 12px; display:flex; justify-content:space-between; align-items:center; font-size:14px; font-weight:700; }
        .db-score-num { font-size:20px; font-weight:800; }
        .db-status { background:var(--tg-theme-secondary-bg-color, #1e1e1e); border-radius:14px; padding:10px 14px; font-size:14px; font-weight:600; color:#2ecc71; text-align:center; line-height:1.35; }
        .db-board-box { background:rgba(255,255,255,0.04); border-radius:16px; padding:18px; display:flex; justify-content:center; align-items:center; }
        .db-grid { position:relative; width:280px; height:280px; touch-action:none; }
        .db-dot { position:absolute; width:12px; height:12px; border-radius:50%; background:#ffffff; transform:translate(-50%, -50%); z-index:4; pointer-events:none; box-shadow:0 0 6px rgba(0,0,0,0.4); }
        .db-box-fill { position:absolute; border-radius:6px; display:flex; align-items:center; justify-content:center; font-size:18px; font-weight:800; z-index:1; pointer-events:none; }
        .db-box-fill.p1 { background:rgba(46, 166, 255, 0.35); color:#5ec2ff; }
        .db-box-fill.p2 { background:rgba(231, 76, 60, 0.35); color:#ff7b6b; }
        .db-edge { position:absolute; background:rgba(160, 160, 160, 0.22); border-radius:999px; cursor:pointer; z-index:3; transition:background 0.12s ease; }
        .db-edge:hover { background:rgba(160, 160, 160, 0.45); }
        .db-edge.taken.p1 { background:#2ea6ff; cursor:default; }
        .db-edge.taken.p2 { background:#e74c3c; cursor:default; }
        .db-actions { display:grid; grid-template-columns:1fr 1fr; gap:8px; }
        .db-btn { padding:11px; border-radius:12px; border:none; font-size:14px; font-weight:700; cursor:pointer; background:var(--tg-theme-button-color, #2ea6ff); color:var(--tg-theme-button-text-color, #ffffff); }
        .db-btn.secondary { background:var(--tg-theme-secondary-bg-color, #2a2a2a); color:var(--tg-theme-text-color, #ffffff); }
        .db-btn.invite { grid-column:span 2; background:#2ecc71; color:#0b1f12; }
      </style>
      <div class="db-wrap">
        <div class="db-mode-switch">
          <button id="db-mode-bot" class="db-mode-btn active">🤖 Против бота</button>
          <button id="db-mode-pvp" class="db-mode-btn">👥 Против друга</button>
        </div>

        <div class="db-scoreboard">
          <div class="db-score-card" style="border-left:4px solid #2ea6ff;">
            <span id="db-p1-name">Вы</span>
            <span class="db-score-num" id="db-p1-score">0</span>
          </div>
          <div class="db-score-card" style="border-left:4px solid #e74c3c;">
            <span id="db-p2-name">Бот</span>
            <span class="db-score-num" id="db-p2-score">0</span>
          </div>
        </div>

        <div class="db-status" id="db-status">Загрузка...</div>

        <div class="db-board-box">
          <div class="db-grid" id="db-grid"></div>
        </div>

        <div class="db-actions">
          <button class="db-btn invite" id="db-invite" style="display:none;">📩 Пригласить друга в этот матч</button>
          <button class="db-btn secondary" style="grid-column:span 2;" id="db-new">🔄 Новая партия</button>
        </div>
      </div>
    `;

    const { SUPABASE_URL, SUPABASE_ANON_KEY, BOT_USERNAME, APP_SHORT_NAME } = hub.config;
    const playerId = hub.player.id;
    const userName = hub.player.name;

    // Владельцы рёбер и квадратов: 0 = свободно, "p1" = первый игрок (создатель / вы в боте), "p2" = второй игрок / бот
    const make2D = (rows, cols, fill = 0) => Array.from({ length: rows }, () => Array(cols).fill(fill));

    let mode = "bot"; // bot | pvp
    let hEdges = make2D(DOTS, BOXES, 0); // [r][c] где r: 0..4, c: 0..3
    let vEdges = make2D(BOXES, DOTS, 0); // [r][c] где r: 0..3, c: 0..4
    let boxes = make2D(BOXES, BOXES, 0); // [r][c] где r: 0..3, c: 0..3
    let scores = { p1: 0, p2: 0 };
    let currentTurn = "p1"; // в режиме бота: "p1" | "p2"
    let finished = false;
    let statusText = "";
    let match = null;

    const countBoxSides = (r, c, h = hEdges, v = vEdges) => {
      let sides = 0;
      if (h[r][c]) sides++;
      if (h[r + 1][c]) sides++;
      if (v[r][c]) sides++;
      if (v[r][c + 1]) sides++;
      return sides;
    };

    const claimCompletedBoxes = (ownerRole, h = hEdges, v = vEdges, b = boxes) => {
      let claimed = 0;
      for (let r = 0; r < BOXES; r++) {
        for (let c = 0; c < BOXES; c++) {
          if (!b[r][c] && countBoxSides(r, c, h, v) === 4) {
            b[r][c] = ownerRole;
            claimed++;
          }
        }
      }
      return claimed;
    };

    const recalcScores = (b = boxes) => {
      let p1 = 0;
      let p2 = 0;
      for (let r = 0; r < BOXES; r++) {
        for (let c = 0; c < BOXES; c++) {
          if (b[r][c] === "p1") p1++;
          else if (b[r][c] === "p2") p2++;
        }
      }
      return { p1, p2 };
    };

    const getAllFreeEdges = (h = hEdges, v = vEdges) => {
      const list = [];
      for (let r = 0; r < DOTS; r++) {
        for (let c = 0; c < BOXES; c++) {
          if (!h[r][c]) list.push({ type: "h", r, c });
        }
      }
      for (let r = 0; r < BOXES; r++) {
        for (let c = 0; c < DOTS; c++) {
          if (!v[r][c]) list.push({ type: "v", r, c });
        }
      }
      return list;
    };

    const canPlayerActNow = () => {
      if (finished) return false;
      if (mode === "bot") return currentTurn === "p1";
      if (!match || match.status !== "active") return false;
      const myRole = match.creator_tg_id === playerId ? "p1" : "p2";
      return match.turn_tg_id === playerId && currentTurn === myRole;
    };

    const renderBoard = () => {
      const gridEl = container.querySelector("#db-grid");
      gridEl.innerHTML = "";
      const sizePx = 280;
      const step = sizePx / BOXES; // 70px между точками

      // 1. Захваченные квадраты
      for (let r = 0; r < BOXES; r++) {
        for (let c = 0; c < BOXES; c++) {
          const owner = boxes[r][c];
          if (owner) {
            const boxEl = document.createElement("div");
            boxEl.className = `db-box-fill ${owner}`;
            boxEl.style.left = (c * step + 6) + "px";
            boxEl.style.top = (r * step + 6) + "px";
            boxEl.style.width = (step - 12) + "px";
            boxEl.style.height = (step - 12) + "px";
            boxEl.textContent = owner === "p1" ? (mode === "bot" ? "ВЫ" : "I") : (mode === "bot" ? "БОТ" : "II");
            gridEl.appendChild(boxEl);
          }
        }
      }

      const clickable = canPlayerActNow();

      // 2. Горизонтальные рёбра
      for (let r = 0; r < DOTS; r++) {
        for (let c = 0; c < BOXES; c++) {
          const owner = hEdges[r][c];
          const edgeEl = document.createElement("div");
          edgeEl.className = "db-edge" + (owner ? ` taken ${owner}` : "");
          edgeEl.style.left = (c * step + 8) + "px";
          edgeEl.style.top = (r * step - 5) + "px";
          edgeEl.style.width = (step - 16) + "px";
          edgeEl.style.height = "10px";
          if (!owner && clickable) {
            edgeEl.onclick = () => handleHumanMove("h", r, c);
          }
          gridEl.appendChild(edgeEl);
        }
      }

      // 3. Вертикальные рёбра
      for (let r = 0; r < BOXES; r++) {
        for (let c = 0; c < DOTS; c++) {
          const owner = vEdges[r][c];
          const edgeEl = document.createElement("div");
          edgeEl.className = "db-edge" + (owner ? ` taken ${owner}` : "");
          edgeEl.style.left = (c * step - 5) + "px";
          edgeEl.style.top = (r * step + 8) + "px";
          edgeEl.style.width = "10px";
          edgeEl.style.height = (step - 16) + "px";
          if (!owner && clickable) {
            edgeEl.onclick = () => handleHumanMove("v", r, c);
          }
          gridEl.appendChild(edgeEl);
        }
      }

      // 4. Точки
      for (let r = 0; r < DOTS; r++) {
        for (let c = 0; c < DOTS; c++) {
          const dotEl = document.createElement("div");
          dotEl.className = "db-dot";
          dotEl.style.left = (c * step) + "px";
          dotEl.style.top = (r * step) + "px";
          gridEl.appendChild(dotEl);
        }
      }
    };

    const renderUI = () => {
      container.querySelector("#db-mode-bot").classList.toggle("active", mode === "bot");
      container.querySelector("#db-mode-pvp").classList.toggle("active", mode === "pvp");

      if (mode === "bot") {
        container.querySelector("#db-p1-name").textContent = "Вы";
        container.querySelector("#db-p2-name").textContent = "Бот";
      } else {
        const p1Label = match?.creator_name || "Создатель";
        const p2Label = match?.opponent_name || "Соперник";
        container.querySelector("#db-p1-name").textContent = p1Label;
        container.querySelector("#db-p2-name").textContent = p2Label;
      }

      container.querySelector("#db-p1-score").textContent = scores.p1;
      container.querySelector("#db-p2-score").textContent = scores.p2;
      container.querySelector("#db-status").textContent = statusText;
      container.querySelector("#db-invite").style.display = (mode === "pvp" && match?.match_code) ? "block" : "none";

      renderBoard();
    };

    const finalizeIfBoardFull = () => {
      const total = scores.p1 + scores.p2;
      if (total < BOXES * BOXES) return false;

      finished = true;
      if (mode === "bot") {
        if (scores.p1 > scores.p2) {
          const pts = scores.p1 * 10 + (scores.p1 - scores.p2) * 5;
          statusText = `🏆 Победа ${scores.p1}:${scores.p2}! +${pts} к рекорду`;
          hub.saveScore("dots_boxes", pts);
          hub.haptic("notification", "success");
        } else if (scores.p1 === scores.p2) {
          statusText = `Ничья ${scores.p1}:${scores.p2}! Сыграем ещё раз?`;
          hub.haptic("impact", "medium");
        } else {
          statusText = `Бот выиграл ${scores.p2}:${scores.p1}. Попробуем реванш?`;
          hub.haptic("notification", "error");
        }
      } else if (match) {
        const myRole = match.creator_tg_id === playerId ? "p1" : "p2";
        const oppRole = myRole === "p1" ? "p2" : "p1";
        match.status = "finished";
        if (scores[myRole] > scores[oppRole]) {
          match.winner_tg_id = playerId;
          const pts = scores[myRole] * 12 + 20;
          statusText = `🏆 Вы победили ${scores[myRole]}:${scores[oppRole]}! +${pts} к рекорду`;
          hub.saveScore("dots_boxes", pts);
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
      return true;
    };

    // Умный ход бота: сначала замыкает квадрат, иначе старается не открыть 3-ю сторону квадрата сопернику
    const pickBotEdge = () => {
      const free = getAllFreeEdges();
      if (!free.length) return null;

      const completing = [];
      const safeMoves = [];

      for (const edge of free) {
        if (edge.type === "h") hEdges[edge.r][edge.c] = "p2";
        else vEdges[edge.r][edge.c] = "p2";

        let makesBox = false;
        let givesThreeSidesToEnemy = false;

        for (let r = 0; r < BOXES; r++) {
          for (let c = 0; c < BOXES; c++) {
            const sides = countBoxSides(r, c);
            if (!boxes[r][c] && sides === 4) makesBox = true;
            if (!boxes[r][c] && sides === 3) givesThreeSidesToEnemy = true;
          }
        }

        if (edge.type === "h") hEdges[edge.r][edge.c] = 0;
        else vEdges[edge.r][edge.c] = 0;

        if (makesBox) completing.push(edge);
        else if (!givesThreeSidesToEnemy) safeMoves.push(edge);
      }

      if (completing.length) return completing[Math.floor(Math.random() * completing.length)];
      if (safeMoves.length) return safeMoves[Math.floor(Math.random() * safeMoves.length)];
      return free[Math.floor(Math.random() * free.length)];
    };

    const runBotTurn = () => {
      if (hub.activeGameId !== "dots_boxes" || mode !== "bot" || finished || currentTurn !== "p2") return;
      const move = pickBotEdge();
      if (!move) return;

      if (move.type === "h") hEdges[move.r][move.c] = "p2";
      else vEdges[move.r][move.c] = "p2";

      const claimed = claimCompletedBoxes("p2");
      scores = recalcScores();

      if (finalizeIfBoardFull()) {
        renderUI();
        return;
      }

      if (claimed > 0) {
        statusText = `Бот захватил квадрат (+${claimed}) и ходит ещё раз...`;
        renderUI();
        this.botTimer = setTimeout(runBotTurn, 480);
      } else {
        currentTurn = "p1";
        statusText = "Ваш ход! Проведите линию между соседними точками";
        renderUI();
      }
    };

    // --- SUPABASE PVP ---
    const fetchMatch = async (code) => {
      if (!SUPABASE_URL.startsWith("http")) return null;
      const res = await fetch(
        `${SUPABASE_URL}/rest/v1/db_matches?match_code=eq.${encodeURIComponent(code)}&select=*`,
        { headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` } }
      );
      const rows = await res.json();
      return Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
    };

    const upsertMatch = async (m) => {
      if (!SUPABASE_URL.startsWith("http")) return;
      m.updated_at = new Date().toISOString();
      await fetch(`${SUPABASE_URL}/rest/v1/db_matches?on_conflict=match_code`, {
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

      hEdges = m.h_edges;
      vEdges = m.v_edges;
      boxes = m.boxes;
      scores = m.scores || recalcScores();
      finished = m.status === "finished";

      const myRole = isCreator ? "p1" : "p2";
      currentTurn = m.turn_tg_id === m.creator_tg_id ? "p1" : "p2";

      if (finished) {
        finalizeIfBoardFull();
      } else if (m.status === "waiting" || !m.opponent_tg_id) {
        statusText = `Матч ${m.match_code}: ждём друга. Нажмите «Пригласить друга»`;
      } else if (m.turn_tg_id === playerId) {
        statusText = `Ваш ход (${myRole === "p1" ? "синий" : "красный"})! Проведите линию`;
      } else {
        const oppName = isCreator ? (m.opponent_name || "Соперник") : m.creator_name;
        statusText = `Ход соперника (${oppName}) — ждём...`;
      }

      renderUI();
    };

    const startPolling = () => {
      clearInterval(this.pollTimer);
      this.pollTimer = setInterval(async () => {
        if (hub.activeGameId !== "dots_boxes" || mode !== "pvp" || !match?.match_code) return;
        const fresh = await fetchMatch(match.match_code);
        if (fresh && JSON.stringify(fresh) !== JSON.stringify(match)) {
          applyMatchState(fresh);
        }
      }, 3000);
    };

    const handleHumanMove = async (type, r, c) => {
      if (!canPlayerActNow()) return;
      if (type === "h" && hEdges[r][c]) return;
      if (type === "v" && vEdges[r][c]) return;

      if (mode === "bot") {
        if (type === "h") hEdges[r][c] = "p1";
        else vEdges[r][c] = "p1";

        const claimed = claimCompletedBoxes("p1");
        scores = recalcScores();

        if (finalizeIfBoardFull()) {
          renderUI();
          return;
        }

        if (claimed > 0) {
          hub.haptic("impact", "medium");
          statusText = `Квадрат захвачен (+${claimed})! Ваш дополнительный ход`;
          renderUI();
        } else {
          hub.haptic("impact", "light");
          currentTurn = "p2";
          statusText = "Ход бота...";
          renderUI();
          this.botTimer = setTimeout(runBotTurn, 450);
        }
        return;
      }

      // Мультиплеер
      if (!match) return;
      const isCreator = match.creator_tg_id === playerId;
      const myRole = isCreator ? "p1" : "p2";

      if (type === "h") hEdges[r][c] = myRole;
      else vEdges[r][c] = myRole;

      const claimed = claimCompletedBoxes(myRole);
      scores = recalcScores();
      match.h_edges = hEdges;
      match.v_edges = vEdges;
      match.boxes = boxes;
      match.scores = scores;

      if (!finalizeIfBoardFull() && claimed === 0) {
        match.turn_tg_id = isCreator ? match.opponent_tg_id : match.creator_tg_id;
      }

      hub.haptic("impact", claimed > 0 ? "medium" : "light");
      await upsertMatch(match);
      applyMatchState(match);
    };

    const startBotMode = () => {
      clearTimeout(this.botTimer);
      clearInterval(this.pollTimer);
      mode = "bot";
      match = null;
      hEdges = make2D(DOTS, BOXES, 0);
      vEdges = make2D(BOXES, DOTS, 0);
      boxes = make2D(BOXES, BOXES, 0);
      scores = { p1: 0, p2: 0 };
      currentTurn = "p1";
      finished = false;
      statusText = "Ваш ход! Замкните квадрат, чтобы получить +1 очко и доп. ход";
      renderUI();
    };

    const startPvpMode = async () => {
      clearTimeout(this.botTimer);
      clearInterval(this.pollTimer);
      mode = "pvp";
      hEdges = make2D(DOTS, BOXES, 0);
      vEdges = make2D(BOXES, DOTS, 0);
      boxes = make2D(BOXES, BOXES, 0);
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
        h_edges: hEdges,
        v_edges: vEdges,
        boxes: boxes,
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

    container.querySelector("#db-mode-bot").onclick = startBotMode;
    container.querySelector("#db-mode-pvp").onclick = startPvpMode;
    container.querySelector("#db-new").onclick = () => {
      if (mode === "bot") startBotMode();
      else startPvpMode();
    };
    container.querySelector("#db-invite").onclick = () => {
      if (!match?.match_code) return;
      const appLink = `https://t.me/${BOT_USERNAME}/${APP_SHORT_NAME}?startapp=${encodeURIComponent("db_" + match.match_code)}`;
      const shareUrl = `https://t.me/share/url?url=${encodeURIComponent(appLink)}&text=${encodeURIComponent("Го в «Палочки и квадраты»! Заходи по ссылке:")}`;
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
