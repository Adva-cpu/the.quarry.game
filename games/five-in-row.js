GameHub.register({
  id: "five_in_row",
  icon: "⭕",
  title: "5 в ряд",
  desc: "Собери линию из 5 знаков на поле 12×12 против бота или друга",
  botTimer: null,
  pollTimer: null,

  mount(container, hub, invitedMatchCode = null) {
    const SIZE = 12;
    const WIN_LEN = 5;

    container.innerHTML = `
      <style>
        .fr-wrap { width:100%; max-width:420px; margin:0 auto; padding:0 14px 28px; display:flex; flex-direction:column; gap:12px; }
        .fr-mode-switch { display:grid; grid-template-columns:1fr 1fr; gap:8px; }
        .fr-mode-btn { padding:10px; border-radius:12px; border:1px solid rgba(150,150,150,0.25); background:var(--tg-theme-secondary-bg-color, #1e1e1e); color:var(--tg-theme-text-color, #ffffff); font-size:14px; font-weight:600; cursor:pointer; }
        .fr-mode-btn.active { background:var(--tg-theme-button-color, #2ea6ff); color:var(--tg-theme-button-text-color, #ffffff); border-color:transparent; }
        .fr-status { background:var(--tg-theme-secondary-bg-color, #1e1e1e); border-radius:14px; padding:10px 14px; font-size:14px; font-weight:600; color:#2ecc71; text-align:center; line-height:1.35; }
        .fr-board-box { background:rgba(255,255,255,0.04); border-radius:16px; padding:8px; }
        .fr-grid { display:grid; grid-template-columns:repeat(12, 1fr); gap:2px; width:100%; aspect-ratio:1/1; }
        .fr-cell { aspect-ratio:1/1; border-radius:5px; background:rgba(255,255,255,0.06); border:1px solid rgba(255,255,255,0.06); display:flex; align-items:center; justify-content:center; font-size:15px; font-weight:800; cursor:pointer; }
        .fr-cell.x { color:#2ea6ff; }
        .fr-cell.o { color:#ff6b6b; }
        .fr-cell.win { background:rgba(46, 204, 113, 0.35); border-color:#2ecc71; }
        .fr-actions { display:grid; grid-template-columns:1fr 1fr; gap:8px; }
        .fr-btn { padding:11px; border-radius:12px; border:none; font-size:14px; font-weight:700; cursor:pointer; background:var(--tg-theme-button-color, #2ea6ff); color:var(--tg-theme-button-text-color, #ffffff); }
        .fr-btn.secondary { background:var(--tg-theme-secondary-bg-color, #2a2a2a); color:var(--tg-theme-text-color, #ffffff); }
        .fr-btn.invite { grid-column:span 2; background:#2ecc71; color:#0b1f12; }
      </style>
      <div class="fr-wrap">
        <div class="fr-mode-switch">
          <button id="fr-mode-bot" class="fr-mode-btn active">🤖 Против бота</button>
          <button id="fr-mode-pvp" class="fr-mode-btn">👥 Против друга</button>
        </div>

        <div class="fr-status" id="fr-status">Загрузка...</div>

        <div class="fr-board-box">
          <div class="fr-grid" id="fr-grid"></div>
        </div>

        <div class="fr-actions">
          <button class="fr-btn invite" id="fr-invite" style="display:none;">📩 Пригласить друга в этот матч</button>
          <button class="fr-btn secondary" style="grid-column:span 2;" id="fr-new">🔄 Новая партия</button>
        </div>
      </div>
    `;

    const { SUPABASE_URL, SUPABASE_ANON_KEY, BOT_USERNAME, APP_SHORT_NAME } = hub.config;
    const playerId = hub.player.id;
    const userName = hub.player.name;

    const createEmptyBoard = () => Array.from({ length: SIZE }, () => Array(SIZE).fill(0));

    // В режиме бота: игрок = "X", бот = "O"
    // В PvP: создатель = "X", второй игрок = "O"
    let mode = "bot"; // bot | pvp
    let board = createEmptyBoard();
    let currentMark = "X";
    let movesCount = 0;
    let finished = false;
    let winningLine = []; // [[r,c], ...]
    let statusText = "";
    let match = null;

    const checkWinFromCell = (b, r, c, mark) => {
      const dirs = [
        [0, 1],
        [1, 0],
        [1, 1],
        [1, -1]
      ];

      for (const [dr, dc] of dirs) {
        const line = [[r, c]];

        let nr = r + dr;
        let nc = c + dc;
        while (nr >= 0 && nr < SIZE && nc >= 0 && nc < SIZE && b[nr][nc] === mark) {
          line.push([nr, nc]);
          nr += dr;
          nc += dc;
        }

        nr = r - dr;
        nc = c - dc;
        while (nr >= 0 && nr < SIZE && nc >= 0 && nc < SIZE && b[nr][nc] === mark) {
          line.unshift([nr, nc]);
          nr -= dr;
          nc -= dc;
        }

        if (line.length >= WIN_LEN) {
          return line;
        }
      }
      return null;
    };

    const isBoardFull = (b) => b.every((row) => row.every((cell) => cell !== 0));

    const canPlayerActNow = () => {
      if (finished) return false;
      if (mode === "bot") return currentMark === "X";
      if (!match || match.status !== "active") return false;
      const myMark = match.creator_tg_id === playerId ? "X" : "O";
      return match.turn_tg_id === playerId && currentMark === myMark;
    };

    const renderBoard = () => {
      const gridEl = container.querySelector("#fr-grid");
      gridEl.innerHTML = "";
      const winSet = new Set(winningLine.map(([r, c]) => `${r},${c}`));
      const clickable = canPlayerActNow();

      for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
          const val = board[r][c];
          const cell = document.createElement("div");
          cell.className = "fr-cell";
          if (val === "X") {
            cell.classList.add("x");
            cell.textContent = "✕";
          } else if (val === "O") {
            cell.classList.add("o");
            cell.textContent = "◯";
          }
          if (winSet.has(`${r},${c}`)) {
            cell.classList.add("win");
          }
          if (!val && clickable) {
            cell.onclick = () => handleHumanMove(r, c);
          }
          gridEl.appendChild(cell);
        }
      }
    };

    const renderUI = () => {
      container.querySelector("#fr-mode-bot").classList.toggle("active", mode === "bot");
      container.querySelector("#fr-mode-pvp").classList.toggle("active", mode === "pvp");
      container.querySelector("#fr-status").textContent = statusText;
      container.querySelector("#fr-invite").style.display = (mode === "pvp" && match?.match_code) ? "block" : "none";
      renderBoard();
    };

    // Оценка привлекательности клетки для бота ("O" атакует, "X" блокируем)
    const scoreLineForMark = (b, r, c, dr, dc, mark) => {
      let count = 1;
      let openEnds = 0;

      let nr = r + dr;
      let nc = c + dc;
      while (nr >= 0 && nr < SIZE && nc >= 0 && nc < SIZE && b[nr][nc] === mark) {
        count++;
        nr += dr;
        nc += dc;
      }
      if (nr >= 0 && nr < SIZE && nc >= 0 && nc < SIZE && b[nr][nc] === 0) openEnds++;

      nr = r - dr;
      nc = c - dc;
      while (nr >= 0 && nr < SIZE && nc >= 0 && nc < SIZE && b[nr][nc] === mark) {
        count++;
        nr -= dr;
        nc -= dc;
      }
      if (nr >= 0 && nr < SIZE && nc >= 0 && nc < SIZE && b[nr][nc] === 0) openEnds++;

      if (count >= 5) return 100000;
      if (count === 4 && openEnds >= 1) return 15000;
      if (count === 3 && openEnds === 2) return 2500;
      if (count === 3 && openEnds === 1) return 500;
      if (count === 2 && openEnds === 2) return 150;
      if (count === 2 && openEnds === 1) return 30;
      return count * 5 + openEnds;
    };

    const evaluateCellForBot = (b, r, c) => {
      const dirs = [[0, 1], [1, 0], [1, 1], [1, -1]];
      let attackScore = 0;
      let defenseScore = 0;

      b[r][c] = "O";
      for (const [dr, dc] of dirs) {
        attackScore += scoreLineForMark(b, r, c, dr, dc, "O");
      }
      b[r][c] = 0;

      b[r][c] = "X";
      for (const [dr, dc] of dirs) {
        const s = scoreLineForMark(b, r, c, dr, dc, "X");
        // Блокировку 4 в ряд ценим очень высоко, но победу бота ставим выше
        defenseScore += s >= 15000 ? s : Math.round(s * 0.9);
      }
      b[r][c] = 0;

      const centerDist = Math.abs(r - SIZE / 2) + Math.abs(c - SIZE / 2);
      return attackScore + defenseScore - centerDist * 2;
    };

    const pickBotMove = () => {
      let hasAnyStone = false;
      for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
          if (board[r][c] !== 0) hasAnyStone = true;
        }
      }
      if (!hasAnyStone) return [Math.floor(SIZE / 2), Math.floor(SIZE / 2)];

      let bestScore = -Infinity;
      let bestCells = [];

      for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
          if (board[r][c] !== 0) continue;
          const sc = evaluateCellForBot(board, r, c);
          if (sc > bestScore) {
            bestScore = sc;
            bestCells = [[r, c]];
          } else if (sc === bestScore) {
            bestCells.push([r, c]);
          }
        }
      }

      return bestCells.length ? bestCells[Math.floor(Math.random() * bestCells.length)] : null;
    };

    const runBotTurn = () => {
      if (hub.activeGameId !== "five_in_row" || mode !== "bot" || finished || currentMark !== "O") return;
      const move = pickBotMove();
      if (!move) return;

      const [r, c] = move;
      board[r][c] = "O";
      movesCount++;

      const win = checkWinFromCell(board, r, c, "O");
      if (win) {
        finished = true;
        winningLine = win;
        statusText = "Бот собрал 5 в ряд. Нажмите «Новая партия» для реванша!";
        hub.haptic("notification", "error");
        renderUI();
        return;
      }

      if (isBoardFull(board)) {
        finished = true;
        statusText = "Ничья — всё поле заполнено!";
        hub.haptic("impact", "medium");
        renderUI();
        return;
      }

      currentMark = "X";
      statusText = "Ваш ход (✕) — поставьте знак на поле";
      renderUI();
    };

    // --- SUPABASE PVP ---
    const fetchMatch = async (code) => {
      if (!SUPABASE_URL.startsWith("http")) return null;
      const res = await fetch(
        `${SUPABASE_URL}/rest/v1/fr_matches?match_code=eq.${encodeURIComponent(code)}&select=*`,
        { headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` } }
      );
      const rows = await res.json();
      return Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
    };

    const upsertMatch = async (m) => {
      if (!SUPABASE_URL.startsWith("http")) return;
      m.updated_at = new Date().toISOString();
      await fetch(`${SUPABASE_URL}/rest/v1/fr_matches?on_conflict=match_code`, {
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

      board = m.board;
      finished = m.status === "finished";
      winningLine = Array.isArray(m.winning_line) ? m.winning_line : [];
      currentMark = m.turn_tg_id === m.creator_tg_id ? "X" : "O";

      const myMark = isCreator ? "X" : "O";
      if (finished) {
        if (m.winner_tg_id === playerId) {
          statusText = `🏆 Вы победили в дуэли (${myMark})!`;
        } else if (m.winner_tg_id) {
          statusText = "Победил соперник";
        } else {
          statusText = "Ничья — поле заполнено!";
        }
      } else if (m.status === "waiting" || !m.opponent_tg_id) {
        statusText = `Матч ${m.match_code}: ждём друга. Нажмите «Пригласить друга»`;
      } else if (m.turn_tg_id === playerId) {
        statusText = `Ваш ход (${myMark === "X" ? "✕" : "◯"}) — выберите клетку`;
      } else {
        const oppName = isCreator ? (m.opponent_name || "Соперник") : m.creator_name;
        statusText = `Ход соперника (${oppName}) — ждём...`;
      }

      renderUI();
    };

    const startPolling = () => {
      clearInterval(this.pollTimer);
      this.pollTimer = setInterval(async () => {
        if (hub.activeGameId !== "five_in_row" || mode !== "pvp" || !match?.match_code) return;
        const fresh = await fetchMatch(match.match_code);
        if (fresh && JSON.stringify(fresh) !== JSON.stringify(match)) {
          applyMatchState(fresh);
        }
      }, 3000);
    };

    const handleHumanMove = async (r, c) => {
      if (!canPlayerActNow() || board[r][c] !== 0) return;

      if (mode === "bot") {
        board[r][c] = "X";
        movesCount++;
        hub.haptic("impact", "light");

        const win = checkWinFromCell(board, r, c, "X");
        if (win) {
          finished = true;
          winningLine = win;
          const pts = Math.max(25, 160 - movesCount * 2);
          statusText = `🏆 Победа за ${movesCount} ходов! +${pts} к рекорду`;
          hub.saveScore("five_in_row", pts);
          hub.haptic("notification", "success");
          renderUI();
          return;
        }

        if (isBoardFull(board)) {
          finished = true;
          statusText = "Ничья — всё поле заполнено!";
          renderUI();
          return;
        }

        currentMark = "O";
        statusText = "Ход бота (◯)...";
        renderUI();
        this.botTimer = setTimeout(runBotTurn, 350);
        return;
      }

      // Мультиплеер
      if (!match) return;
      const isCreator = match.creator_tg_id === playerId;
      const myMark = isCreator ? "X" : "O";

      board[r][c] = myMark;
      match.board = board;
      hub.haptic("impact", "light");

      const win = checkWinFromCell(board, r, c, myMark);
      if (win) {
        match.status = "finished";
        match.winner_tg_id = playerId;
        match.winning_line = win;
        hub.saveScore("five_in_row", 120);
        hub.haptic("notification", "success");
      } else if (isBoardFull(board)) {
        match.status = "finished";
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
      board = createEmptyBoard();
      currentMark = "X";
      movesCount = 0;
      finished = false;
      winningLine = [];
      statusText = "Ваш ход (✕) — соберите 5 знаков в ряд по любой линии";
      renderUI();
    };

    const startPvpMode = async () => {
      clearTimeout(this.botTimer);
      clearInterval(this.pollTimer);
      mode = "pvp";
      board = createEmptyBoard();
      currentMark = "X";
      movesCount = 0;
      finished = false;
      winningLine = [];

      const code = Math.random().toString(36).slice(2, 8);
      const created = {
        match_code: code,
        creator_tg_id: playerId,
        creator_name: userName,
        opponent_tg_id: null,
        opponent_name: null,
        board: board,
        turn_tg_id: playerId,
        status: "waiting",
        winner_tg_id: null,
        winning_line: []
      };
      statusText = "Создаём матч...";
      renderUI();
      await upsertMatch(created);
      applyMatchState(created);
      startPolling();
    };

    container.querySelector("#fr-mode-bot").onclick = startBotMode;
    container.querySelector("#fr-mode-pvp").onclick = startPvpMode;
    container.querySelector("#fr-new").onclick = () => {
      if (mode === "bot") startBotMode();
      else startPvpMode();
    };
    container.querySelector("#fr-invite").onclick = () => {
      if (!match?.match_code) return;
      const appLink = `https://t.me/${BOT_USERNAME}/${APP_SHORT_NAME}?startapp=${encodeURIComponent("fr_" + match.match_code)}`;
      const shareUrl = `https://t.me/share/url?url=${encodeURIComponent(appLink)}&text=${encodeURIComponent("Го в «5 в ряд»! Заходи по ссылке:")}`;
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
