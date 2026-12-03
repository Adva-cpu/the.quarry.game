GameHub.register({
  id: "sea_battle",
  icon: "⚓",
  title: "Морской бой 10×10",
  desc: "Классический флот против бота или друга по ссылке",
  botTimer: null,
  pollTimer: null,

  mount(container, hub, invitedMatchCode = null) {
    const SIZE = 10;
    const COLS = ["А", "Б", "В", "Г", "Д", "Е", "Ж", "З", "И", "К"];
    const FLEET_CONFIG = [4, 3, 3, 2, 2, 2, 1, 1, 1, 1];
    const STORAGE_KEY = "sb_saved_fleet_v1";

    container.innerHTML = `
      <style>
        .sb-wrap { width:100%; max-width:420px; margin:0 auto; padding:0 14px 28px; display:flex; flex-direction:column; gap:12px; }
        .sb-mode-switch { display:grid; grid-template-columns:1fr 1fr; gap:8px; }
        .sb-mode-btn { padding:10px; border-radius:12px; border:1px solid rgba(150,150,150,0.25); background:var(--tg-theme-secondary-bg-color, #1e1e1e); color:var(--tg-theme-text-color, #ffffff); font-size:14px; font-weight:600; cursor:pointer; }
        .sb-mode-btn.active { background:var(--tg-theme-button-color, #2ea6ff); color:var(--tg-theme-button-text-color, #ffffff); border-color:transparent; }
        .sb-status { background:var(--tg-theme-secondary-bg-color, #1e1e1e); border-radius:14px; padding:10px 14px; font-size:14px; font-weight:600; color:#2ecc71; text-align:center; line-height:1.35; }
        .sb-actions { display:grid; grid-template-columns:1fr 1fr; gap:8px; }
        .sb-btn { padding:11px; border-radius:12px; border:none; font-size:14px; font-weight:700; cursor:pointer; background:var(--tg-theme-button-color, #2ea6ff); color:var(--tg-theme-button-text-color, #ffffff); }
        .sb-btn:disabled { opacity:0.4; cursor:default; }
        .sb-btn.secondary { background:var(--tg-theme-secondary-bg-color, #2a2a2a); color:var(--tg-theme-text-color, #ffffff); }
        .sb-btn.invite { grid-column:span 2; background:#2ecc71; color:#0b1f12; }
        .sb-dock { background:var(--tg-theme-secondary-bg-color, #1a1a1a); border-radius:14px; padding:10px; display:flex; flex-direction:column; gap:8px; }
        .sb-dock-top { display:flex; justify-content:space-between; align-items:center; gap:8px; font-size:12px; color:var(--tg-theme-hint-color, #bbbbbb); }
        .sb-dock-btns { display:flex; gap:6px; }
        .sb-mini-btn { padding:6px 10px; border-radius:8px; border:1px solid rgba(150,150,150,0.25); background:rgba(255,255,255,0.06); color:var(--tg-theme-text-color, #ffffff); font-size:12px; font-weight:700; cursor:pointer; }
        .sb-ships-pool { display:flex; flex-wrap:wrap; gap:6px; }
        .sb-ship-chip { padding:6px 10px; border-radius:8px; border:1px solid rgba(46,204,113,0.45); background:rgba(46,204,113,0.14); color:var(--tg-theme-text-color, #ffffff); font-size:12px; font-weight:700; cursor:pointer; }
        .sb-ship-chip.selected { background:#2ea6ff; border-color:#2ea6ff; color:#ffffff; }
        .sb-ship-chip.placed { opacity:0.35; background:rgba(150,150,150,0.15); border-color:transparent; }
        .sb-board-section { display:flex; flex-direction:column; gap:6px; }
        .sb-board-header { display:flex; justify-content:space-between; align-items:center; font-size:13px; font-weight:700; color:var(--tg-theme-hint-color, #aaaaaa); padding:0 2px; }
        .sb-matrix { display:grid; grid-template-columns:20px repeat(10, 1fr); gap:2px; width:100%; background:rgba(255,255,255,0.04); padding:6px; border-radius:12px; }
        .sb-axis { display:flex; align-items:center; justify-content:center; font-size:11px; font-weight:700; color:var(--tg-theme-hint-color, #888888); aspect-ratio:1/1; }
        .sb-cell { aspect-ratio:1/1; border-radius:4px; background:rgba(46,166,255,0.16); border:1px solid rgba(255,255,255,0.08); display:flex; align-items:center; justify-content:center; font-size:12px; font-weight:800; cursor:pointer; }
        .sb-cell.ship { background:rgba(46,204,113,0.48); border-color:rgba(46,204,113,0.85); }
        .sb-cell.preview-ok { background:rgba(46,166,255,0.45); border-color:#2ea6ff; }
        .sb-cell.preview-bad { background:rgba(231,76,60,0.45); border-color:#e74c3c; }
        .sb-cell.miss { background:rgba(150,150,150,0.22); color:#aaaaaa; }
        .sb-cell.hit { background:rgba(230,126,34,0.85); color:#ffffff; }
        .sb-cell.sunk { background:rgba(231,76,60,0.9); color:#ffffff; }
      </style>
      <div class="sb-wrap">
        <div class="sb-mode-switch">
          <button id="sb-mode-bot" class="sb-mode-btn active">🤖 Против бота</button>
          <button id="sb-mode-pvp" class="sb-mode-btn">👥 Против друга</button>
        </div>
        <div class="sb-status" id="sb-status">Загрузка...</div>
        <div class="sb-actions">
          <button class="sb-btn secondary" id="sb-shuffle">🎲 Авторасстановка</button>
          <button class="sb-btn" id="sb-start">⚔️ В бой!</button>
          <button class="sb-btn invite" id="sb-invite" style="display:none;">📩 Пригласить друга в этот матч</button>
          <button class="sb-btn secondary" id="sb-new" style="grid-column:span 2;">🔄 Новая партия</button>
        </div>
        <div class="sb-dock" id="sb-dock">
          <div class="sb-dock-top">
            <span id="sb-orient-label">Направление: Горизонтально</span>
            <div class="sb-dock-btns">
              <button class="sb-mini-btn" id="sb-rotate">↻ Повернуть</button>
              <button class="sb-mini-btn" id="sb-clear">🗑 Очистить</button>
            </div>
          </div>
          <div class="sb-ships-pool" id="sb-ships-pool"></div>
        </div>
        <div class="sb-board-section">
          <div class="sb-board-header">
            <span id="sb-enemy-title">Поле противника</span>
            <span id="sb-enemy-left">Кораблей: 10</span>
          </div>
          <div class="sb-matrix" id="sb-enemy-grid"></div>
        </div>
        <div class="sb-board-section">
          <div class="sb-board-header">
            <span>Ваш флот</span>
            <span id="sb-my-left">Кораблей: 0/10</span>
          </div>
          <div class="sb-matrix" id="sb-my-grid"></div>
        </div>
      </div>
    `;

    const { SUPABASE_URL, SUPABASE_ANON_KEY, BOT_USERNAME, APP_SHORT_NAME } = hub.config;
    const playerId = hub.player.id;
    const userName = hub.player.name;

    const createGrid = () => Array.from({ length: SIZE }, () => Array(SIZE).fill(0));

    let placedShips = [];
    let selectedShipIdx = 0;
    let isHoriz = true;
    let hoverCell = null;

    const buildBoardFromShips = (shipsList) => {
      const b = createGrid();
      for (const sh of shipsList) {
        for (const [r, c] of sh.cells) {
          b[r][c] = 1;
        }
      }
      return b;
    };

    const saveFleetToStorage = (shipsList) => {
      try {
        if (shipsList.length === FLEET_CONFIG.length) {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(shipsList));
        }
      } catch (err) {
        console.error("Не удалось сохранить расстановку:", err);
      }
    };

    const clearSavedFleetStorage = () => {
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch (err) {
        console.error("Не удалось очистить сохранённую расстановку:", err);
      }
    };

    const loadSavedFleetFromStorage = () => {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed) || parsed.length !== FLEET_CONFIG.length) return null;

        const testBoard = createGrid();
        const normalized = [];

        for (let i = 0; i < FLEET_CONFIG.length; i++) {
          const expectedLen = FLEET_CONFIG[i];
          const item = parsed.find((s) => s && s.id === i) || parsed[i];
          if (!item || !Array.isArray(item.cells) || item.cells.length !== expectedLen) return null;

          const cells = item.cells.map(([r, c]) => [Number(r), Number(c)]);
          if (!canPlaceCells(cells, testBoard)) return null;

          for (const [r, c] of cells) testBoard[r][c] = 1;
          normalized.push({
            id: i,
            len: expectedLen,
            cells,
            horiz: Boolean(item.horiz)
          });
        }

        return normalized;
      } catch (err) {
        console.error("Ошибка чтения расстановки:", err);
        return null;
      }
    };

    const canPlaceCells = (cells, board, ignoreShipId = null) => {
      for (const [r, c] of cells) {
        if (!Number.isInteger(r) || !Number.isInteger(c)) return false;
        if (r < 0 || r >= SIZE || c < 0 || c >= SIZE) return false;
      }
      const allowedSet = new Set();
      if (ignoreShipId !== null) {
        const sh = placedShips.find((s) => s.id === ignoreShipId);
        if (sh) sh.cells.forEach(([sr, sc]) => allowedSet.add(`${sr},${sc}`));
      }

      for (const [nr, nc] of cells) {
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            const ar = nr + dr;
            const ac = nc + dc;
            if (ar >= 0 && ar < SIZE && ac >= 0 && ac < SIZE) {
              if (board[ar][ac] === 1 && !allowedSet.has(`${ar},${ac}`)) {
                return false;
              }
            }
          }
        }
      }
      return true;
    };

    const getCandidateCells = (r, c, len, horiz) => {
      const cells = [];
      for (let i = 0; i < len; i++) {
        cells.push([r + (horiz ? 0 : i), c + (horiz ? i : 0)]);
      }
      return cells;
    };

    const generateRandomShipsList = () => {
      const board = createGrid();
      const ships = [];
      FLEET_CONFIG.forEach((len, idx) => {
        let placed = false;
        let guard = 0;
        while (!placed && guard < 1500) {
          guard++;
          const horiz = Math.random() < 0.5;
          const r = Math.floor(Math.random() * (horiz ? SIZE : SIZE - len + 1));
          const c = Math.floor(Math.random() * (horiz ? SIZE - len + 1 : SIZE));
          const cells = getCandidateCells(r, c, len, horiz);
          if (canPlaceCells(cells, board)) {
            for (const [nr, nc] of cells) board[nr][nc] = 1;
            ships.push({ id: idx, len, cells, horiz });
            placed = true;
          }
        }
      });
      return ships;
    };

    const getInitialPlayerFleet = () => {
      const saved = loadSavedFleetFromStorage();
      if (saved) {
        return { ships: saved, fromSaved: true };
      }
      const generated = generateRandomShipsList();
      saveFleetToStorage(generated);
      return { ships: generated, fromSaved: false };
    };

    const getShipsFromBoard = (board) => {
      const seen = createGrid();
      const ships = [];
      for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
          if (board[r][c] === 1 && !seen[r][c]) {
            const cells = [];
            const queue = [[r, c]];
            seen[r][c] = 1;
            while (queue.length) {
              const [cr, cc] = queue.shift();
              cells.push([cr, cc]);
              for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
                const nr = cr + dr;
                const nc = cc + dc;
                if (nr >= 0 && nr < SIZE && nc >= 0 && nc < SIZE && board[nr][nc] === 1 && !seen[nr][nc]) {
                  seen[nr][nc] = 1;
                  queue.push([nr, nc]);
                }
              }
            }
            ships.push({ cells, sunk: false });
          }
        }
      }
      return ships;
    };

    const evaluateShot = (r, c, targetBoard, shotsBoard) => {
      if (targetBoard[r][c] !== 1) {
        shotsBoard[r][c] = 1;
        return "miss";
      }
      shotsBoard[r][c] = 2;
      const ships = getShipsFromBoard(targetBoard);
      const ship = ships.find((s) => s.cells.some(([sr, sc]) => sr === r && sc === c));
      if (!ship) return "hit";
      const allHit = ship.cells.every(([sr, sc]) => shotsBoard[sr][sc] >= 2);
      if (allHit) {
        for (const [sr, sc] of ship.cells) shotsBoard[sr][sc] = 3;
        for (const [sr, sc] of ship.cells) {
          for (let dr = -1; dr <= 1; dr++) {
            for (let dc = -1; dc <= 1; dc++) {
              const nr = sr + dr;
              const nc = sc + dc;
              if (nr >= 0 && nr < SIZE && nc >= 0 && nc < SIZE && shotsBoard[nr][nc] === 0) {
                shotsBoard[nr][nc] = 1;
              }
            }
          }
        }
        return "sunk";
      }
      return "hit";
    };

    const countRemainingDecks = (targetBoard, shotsBoard) => {
      let left = 0;
      for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
          if (targetBoard[r][c] === 1 && shotsBoard[r][c] < 2) left++;
        }
      }
      return left;
    };

    const countRemainingShips = (targetBoard, shotsBoard) => {
      const ships = getShipsFromBoard(targetBoard);
      return ships.filter((s) => !s.cells.every(([sr, sc]) => shotsBoard[sr][sc] >= 2)).length;
    };

    let mode = "bot"; // bot | pvp
    let phase = "SETUP"; // SETUP | PLAYER_TURN | ENEMY_TURN | WAIT_OPPONENT | FINISHED
    let statusText = "";
    let myBoard = createGrid();
    let myShotsOnMe = createGrid();
    let enemyBoard = createGrid();
    let myShotsOnEnemy = createGrid();
    let missesCount = 0;
    let match = null;

    const findNextUnplacedIdx = () => {
      const placedIds = new Set(placedShips.map((s) => s.id));
      for (let i = 0; i < FLEET_CONFIG.length; i++) {
        if (!placedIds.has(i)) return i;
      }
      return -1;
    };

    const syncMyBoardFromPlaced = () => {
      myBoard = buildBoardFromShips(placedShips);
    };

    const renderSetupDock = () => {
      const dock = container.querySelector("#sb-dock");
      dock.style.display = phase === "SETUP" ? "flex" : "none";
      if (phase !== "SETUP") return;

      container.querySelector("#sb-orient-label").textContent =
        `Направление: ${isHoriz ? "Горизонтально (→)" : "Вертикально (↓)"}`;

      const poolEl = container.querySelector("#sb-ships-pool");
      poolEl.innerHTML = "";
      const placedMap = new Map(placedShips.map((s) => [s.id, s]));

      FLEET_CONFIG.forEach((len, idx) => {
        const chip = document.createElement("button");
        const isPlaced = placedMap.has(idx);
        chip.className = "sb-ship-chip";
        if (isPlaced) chip.classList.add("placed");
        if (!isPlaced && idx === selectedShipIdx) chip.classList.add("selected");
        chip.textContent = `${"■".repeat(len)} (${len})`;
        chip.onclick = () => {
          if (isPlaced) {
            placedShips = placedShips.filter((s) => s.id !== idx);
            selectedShipIdx = idx;
            syncMyBoardFromPlaced();
            hub.haptic("impact", "light");
            renderAll();
          } else {
            selectedShipIdx = idx;
            hub.haptic("impact", "light");
            renderAll();
          }
        };
        poolEl.appendChild(chip);
      });
    };

    const handleMyBoardCellClick = (r, c) => {
      if (phase !== "SETUP") return;

      const clickedExisting = placedShips.find((sh) =>
        sh.cells.some(([sr, sc]) => sr === r && sc === c)
      );

      if (clickedExisting) {
        if (clickedExisting.len === 1) {
          placedShips = placedShips.filter((s) => s.id !== clickedExisting.id);
          selectedShipIdx = clickedExisting.id;
          syncMyBoardFromPlaced();
          hub.haptic("impact", "light");
          renderAll();
          return;
        }
        const [anchorR, anchorC] = clickedExisting.cells[0];
        const nextHoriz = !clickedExisting.horiz;
        const rotatedCells = getCandidateCells(anchorR, anchorC, clickedExisting.len, nextHoriz);
        if (canPlaceCells(rotatedCells, myBoard, clickedExisting.id)) {
          clickedExisting.horiz = nextHoriz;
          clickedExisting.cells = rotatedCells;
          syncMyBoardFromPlaced();
          saveFleetToStorage(placedShips);
          hub.haptic("impact", "medium");
        } else {
          placedShips = placedShips.filter((s) => s.id !== clickedExisting.id);
          selectedShipIdx = clickedExisting.id;
          syncMyBoardFromPlaced();
          hub.haptic("impact", "light");
        }
        renderAll();
        return;
      }

      const placedIds = new Set(placedShips.map((s) => s.id));
      if (placedIds.has(selectedShipIdx)) {
        selectedShipIdx = findNextUnplacedIdx();
      }
      if (selectedShipIdx === -1) return;

      const len = FLEET_CONFIG[selectedShipIdx];
      const cells = getCandidateCells(r, c, len, isHoriz);
      if (!canPlaceCells(cells, myBoard)) {
        hub.haptic("notification", "error");
        statusText = "Нельзя поставить сюда: выход за поле или касание другого корабля";
        renderAll();
        return;
      }

      placedShips.push({ id: selectedShipIdx, len, cells, horiz: isHoriz });
      syncMyBoardFromPlaced();
      saveFleetToStorage(placedShips);
      selectedShipIdx = findNextUnplacedIdx();
      hub.haptic("impact", "medium");

      if (placedShips.length === FLEET_CONFIG.length) {
        statusText = "Все 10 кораблей расставлены и сохранены! Нажмите «В бой!»";
      } else {
        statusText = `Поставлено ${placedShips.length} из ${FLEET_CONFIG.length}. Выберите клетку для следующего корабля`;
      }
      renderAll();
    };

    const renderMatrix = (el, board, shots, isEnemy, canShoot) => {
      el.innerHTML = "";
      const corner = document.createElement("div");
      corner.className = "sb-axis";
      el.appendChild(corner);

      for (let c = 0; c < SIZE; c++) {
        const h = document.createElement("div");
        h.className = "sb-axis";
        h.textContent = COLS[c];
        el.appendChild(h);
      }

      let previewSet = new Map();
      if (!isEnemy && phase === "SETUP" && hoverCell && selectedShipIdx !== -1) {
        const len = FLEET_CONFIG[selectedShipIdx];
        const cand = getCandidateCells(hoverCell[0], hoverCell[1], len, isHoriz);
        const ok = canPlaceCells(cand, board);
        for (const [pr, pc] of cand) {
          if (pr >= 0 && pr < SIZE && pc >= 0 && pc < SIZE) {
            previewSet.set(`${pr},${pc}`, ok ? "preview-ok" : "preview-bad");
          }
        }
      }

      for (let r = 0; r < SIZE; r++) {
        const rh = document.createElement("div");
        rh.className = "sb-axis";
        rh.textContent = String(r + 1);
        el.appendChild(rh);

        for (let c = 0; c < SIZE; c++) {
          const cell = document.createElement("div");
          cell.className = "sb-cell";
          const st = shots[r][c];

          if (!isEnemy && board[r][c] === 1) cell.classList.add("ship");
          const prevClass = previewSet.get(`${r},${c}`);
          if (prevClass) cell.classList.add(prevClass);

          if (st === 1) {
            cell.classList.add("miss");
            cell.textContent = "·";
          } else if (st === 2) {
            cell.classList.add("hit");
            cell.textContent = "✕";
          } else if (st === 3) {
            cell.classList.add("sunk");
            cell.textContent = "✕";
          } else if (isEnemy && phase === "FINISHED" && board[r][c] === 1) {
            cell.classList.add("ship");
          }

          if (!isEnemy && phase === "SETUP") {
            cell.onmouseenter = () => {
              hoverCell = [r, c];
              renderAll();
            };
            cell.onmouseleave = () => {
              hoverCell = null;
            };
            cell.onclick = () => handleMyBoardCellClick(r, c);
          } else if (isEnemy && canShoot && st === 0) {
            cell.onclick = () => handlePlayerShot(r, c);
          }

          el.appendChild(cell);
        }
      }
    };

    const renderAll = () => {
      container.querySelector("#sb-mode-bot").classList.toggle("active", mode === "bot");
      container.querySelector("#sb-mode-pvp").classList.toggle("active", mode === "pvp");
      container.querySelector("#sb-status").textContent = statusText;

      const allPlaced = placedShips.length === FLEET_CONFIG.length;
      container.querySelector("#sb-shuffle").disabled = phase !== "SETUP";
      container.querySelector("#sb-start").disabled = phase !== "SETUP" || !allPlaced;
      container.querySelector("#sb-invite").style.display = (mode === "pvp" && match?.match_code) ? "block" : "none";

      container.querySelector("#sb-my-left").textContent =
        phase === "SETUP"
          ? `Кораблей: ${placedShips.length}/${FLEET_CONFIG.length}`
          : `Кораблей: ${countRemainingShips(myBoard, myShotsOnMe)}`;

      container.querySelector("#sb-enemy-left").textContent =
        (mode === "pvp" && (!match?.opponent_board || match?.status === "waiting"))
          ? "Ожидание"
          : `Кораблей: ${countRemainingShips(enemyBoard, myShotsOnEnemy)}`;

      renderSetupDock();
      renderMatrix(container.querySelector("#sb-my-grid"), myBoard, myShotsOnMe, false, false);
      renderMatrix(
        container.querySelector("#sb-enemy-grid"),
        enemyBoard,
        myShotsOnEnemy,
        true,
        phase === "PLAYER_TURN"
      );
    };

    // --- БОТ ---
    const pickBotTarget = () => {
      const wounded = [];
      for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
          if (myShotsOnMe[r][c] === 2) wounded.push([r, c]);
        }
      }
      if (wounded.length) {
        const candidates = [];
        if (wounded.length >= 2) {
          if (wounded[0][0] === wounded[1][0]) {
            const row = wounded[0][0];
            const cols = wounded.map((w) => w[1]).sort((a, b) => a - b);
            if (cols[0] - 1 >= 0 && myShotsOnMe[row][cols[0] - 1] === 0) candidates.push([row, cols[0] - 1]);
            if (cols[cols.length - 1] + 1 < SIZE && myShotsOnMe[row][cols[cols.length - 1] + 1] === 0) {
              candidates.push([row, cols[cols.length - 1] + 1]);
            }
          } else {
            const col = wounded[0][1];
            const rows = wounded.map((w) => w[0]).sort((a, b) => a - b);
            if (rows[0] - 1 >= 0 && myShotsOnMe[rows[0] - 1][col] === 0) candidates.push([rows[0] - 1, col]);
            if (rows[rows.length - 1] + 1 < SIZE && myShotsOnMe[rows[rows.length - 1] + 1][col] === 0) {
              candidates.push([rows[rows.length - 1] + 1, col]);
            }
          }
        }
        if (!candidates.length) {
          const [wr, wc] = wounded[0];
          for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
            const nr = wr + dr;
            const nc = wc + dc;
            if (nr >= 0 && nr < SIZE && nc >= 0 && nc < SIZE && myShotsOnMe[nr][nc] === 0) {
              candidates.push([nr, nc]);
            }
          }
        }
        if (candidates.length) return candidates[Math.floor(Math.random() * candidates.length)];
      }

      const free = [];
      for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
          if (myShotsOnMe[r][c] === 0) free.push([r, c]);
        }
      }
      return free.length ? free[Math.floor(Math.random() * free.length)] : null;
    };

    const runBotShot = () => {
      if (hub.activeGameId !== "sea_battle" || mode !== "bot" || phase !== "ENEMY_TURN") return;
      const target = pickBotTarget();
      if (!target) return;
      const [r, c] = target;
      const coord = `${COLS[c]}${r + 1}`;
      const res = evaluateShot(r, c, myBoard, myShotsOnMe);

      if (res === "miss") {
        phase = "PLAYER_TURN";
        statusText = `Бот промахнулся (${coord}) — ваш ход!`;
        renderAll();
        return;
      }

      if (countRemainingDecks(myBoard, myShotsOnMe) === 0) {
        phase = "FINISHED";
        statusText = "Бот потопил весь ваш флот. Сыграем реванш?";
        hub.haptic("notification", "error");
        renderAll();
        return;
      }

      statusText = res === "sunk"
        ? `💥 Бот потопил корабль (${coord}) и стреляет снова!`
        : `🔥 Бот попал (${coord}) и бьёт снова!`;
      renderAll();
      this.botTimer = setTimeout(runBotShot, 500);
    };

    // --- SUPABASE PVP ---
    const fetchMatch = async (code) => {
      if (!SUPABASE_URL.startsWith("http")) return null;
      const res = await fetch(
        `${SUPABASE_URL}/rest/v1/sb_matches?match_code=eq.${encodeURIComponent(code)}&select=*`,
        { headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` } }
      );
      const rows = await res.json();
      return Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
    };

    const upsertMatch = async (m) => {
      if (!SUPABASE_URL.startsWith("http")) return;
      m.updated_at = new Date().toISOString();
      await fetch(`${SUPABASE_URL}/rest/v1/sb_matches?on_conflict=match_code`, {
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

    const applyPvpMatch = (m) => {
      match = m;
      if (!m) return;

      const isCreator = m.creator_tg_id === playerId;
      if (!isCreator && !m.opponent_tg_id) {
        m.opponent_tg_id = playerId;
        m.opponent_name = userName;
        upsertMatch(m);
      }

      myBoard = isCreator ? m.creator_board : (m.opponent_board || myBoard);
      enemyBoard = isCreator ? (m.opponent_board || createGrid()) : m.creator_board;
      myShotsOnEnemy = isCreator ? (m.creator_shots || createGrid()) : (m.opponent_shots || createGrid());
      myShotsOnMe = isCreator ? (m.opponent_shots || createGrid()) : (m.creator_shots || createGrid());

      if (m.status === "finished") {
        phase = "FINISHED";
        statusText = m.winner_tg_id === playerId
          ? "🏆 Вы победили в дуэли!"
          : "Победил соперник";
        renderAll();
        return;
      }

      if (isCreator && !m.opponent_board) {
        phase = "WAIT_OPPONENT";
        statusText = `Матч ${m.match_code}: ждём, когда друг зайдёт и расставит флот`;
        renderAll();
        return;
      }

      if (!isCreator && !m.opponent_board) {
        phase = "SETUP";
        statusText = `Матч с ${m.creator_name}: загружена ваша расстановка (можно поменять) и жмите «В бой!»`;
        renderAll();
        return;
      }

      phase = m.turn_tg_id === playerId ? "PLAYER_TURN" : "ENEMY_TURN";
      const oppName = isCreator ? (m.opponent_name || "Игрок 2") : m.creator_name;
      statusText = phase === "PLAYER_TURN"
        ? `Ваш ход! Выберите клетку на поле ${oppName}`
        : `Ход соперника (${oppName}) — ждём...`;
      renderAll();
    };

    const startPvpPolling = () => {
      clearInterval(this.pollTimer);
      this.pollTimer = setInterval(async () => {
        if (hub.activeGameId !== "sea_battle" || mode !== "pvp" || !match?.match_code) return;
        const fresh = await fetchMatch(match.match_code);
        if (fresh && JSON.stringify(fresh) !== JSON.stringify(match)) {
          applyPvpMatch(fresh);
        }
      }, 3000);
    };

    // --- ОБЩИЕ ДЕЙСТВИЯ ---
    const handlePlayerShot = async (r, c) => {
      if (phase !== "PLAYER_TURN" || myShotsOnEnemy[r][c] !== 0) return;
      const coord = `${COLS[c]}${r + 1}`;
      const res = evaluateShot(r, c, enemyBoard, myShotsOnEnemy);

      if (mode === "bot") {
        if (res === "miss") {
          missesCount++;
          phase = "ENEMY_TURN";
          statusText = `Мимо (${coord}) — ходит бот...`;
          hub.haptic("impact", "light");
          renderAll();
          this.botTimer = setTimeout(runBotShot, 450);
          return;
        }

        hub.haptic("impact", res === "sunk" ? "heavy" : "medium");
        if (countRemainingDecks(enemyBoard, myShotsOnEnemy) === 0) {
          phase = "FINISHED";
          const pts = Math.max(30, 200 - missesCount * 2);
          statusText = `🏆 Победа! +${pts} очков (промахов: ${missesCount})`;
          hub.saveScore("sea_battle", pts);
          hub.haptic("notification", "success");
          renderAll();
          return;
        }

        statusText = res === "sunk"
          ? `💥 Потоплен (${coord})! Стреляйте ещё раз`
          : `🔥 Попадание (${coord})! Стреляйте ещё раз`;
        renderAll();
        return;
      }

      if (!match) return;
      const isCreator = match.creator_tg_id === playerId;
      if (isCreator) match.creator_shots = myShotsOnEnemy;
      else match.opponent_shots = myShotsOnEnemy;

      if (countRemainingDecks(enemyBoard, myShotsOnEnemy) === 0) {
        match.status = "finished";
        match.winner_tg_id = playerId;
        const pts = Math.max(40, 220 - missesCount * 2);
        hub.saveScore("sea_battle", pts);
        hub.haptic("notification", "success");
      } else if (res === "miss") {
        missesCount++;
        match.turn_tg_id = isCreator ? match.opponent_tg_id : match.creator_tg_id;
        hub.haptic("impact", "light");
      } else {
        hub.haptic("impact", res === "sunk" ? "heavy" : "medium");
      }

      await upsertMatch(match);
      applyPvpMatch(match);
    };

    const initBotMatch = () => {
      clearTimeout(this.botTimer);
      clearInterval(this.pollTimer);
      mode = "bot";
      match = null;
      phase = "SETUP";
      missesCount = 0;
      const fleet = getInitialPlayerFleet();
      placedShips = fleet.ships;
      selectedShipIdx = -1;
      syncMyBoardFromPlaced();
      enemyBoard = buildBoardFromShips(generateRandomShipsList());
      myShotsOnMe = createGrid();
      myShotsOnEnemy = createGrid();
      statusText = fleet.fromSaved
        ? "Загружена ваша сохранённая расстановка! Жмите «В бой!» или поправьте флот"
        : "Расставьте корабли вручную (или оставьте авторасстановку) и жмите «В бой!»";
      renderAll();
    };

    const initPvpMatch = () => {
      clearTimeout(this.botTimer);
      clearInterval(this.pollTimer);
      mode = "pvp";
      match = null;
      phase = "SETUP";
      missesCount = 0;
      const fleet = getInitialPlayerFleet();
      placedShips = fleet.ships;
      selectedShipIdx = -1;
      syncMyBoardFromPlaced();
      enemyBoard = createGrid();
      myShotsOnMe = createGrid();
      myShotsOnEnemy = createGrid();
      statusText = fleet.fromSaved
        ? "Загружена ваша расстановка! Жмите «В бой!», чтобы создать матч для друга"
        : "Подготовьте флот и нажмите «В бой!», чтобы создать матч для друга";
      renderAll();
    };

    container.querySelector("#sb-mode-bot").onclick = initBotMatch;
    container.querySelector("#sb-mode-pvp").onclick = initPvpMatch;

    container.querySelector("#sb-rotate").onclick = () => {
      if (phase !== "SETUP") return;
      isHoriz = !isHoriz;
      hub.haptic("impact", "light");
      renderAll();
    };

    container.querySelector("#sb-clear").onclick = () => {
      if (phase !== "SETUP") return;
      placedShips = [];
      selectedShipIdx = 0;
      clearSavedFleetStorage();
      syncMyBoardFromPlaced();
      statusText = "Поле и сохранённая расстановка очищены: выберите корабль и тапните по полю";
      hub.haptic("impact", "light");
      renderAll();
    };

    container.querySelector("#sb-shuffle").onclick = () => {
      if (phase !== "SETUP") return;
      placedShips = generateRandomShipsList();
      selectedShipIdx = -1;
      syncMyBoardFromPlaced();
      saveFleetToStorage(placedShips);
      statusText = "Новая расстановка сохранена! Можно поправить вручную или нажать «В бой!»";
      hub.haptic("impact", "light");
      renderAll();
    };

    container.querySelector("#sb-start").onclick = async () => {
      if (phase !== "SETUP" || placedShips.length !== FLEET_CONFIG.length) return;
      saveFleetToStorage(placedShips);

      if (mode === "bot") {
        phase = "PLAYER_TURN";
        statusText = "Ваш ход — выберите клетку на поле противника";
        hub.haptic("impact", "medium");
        renderAll();
        return;
      }

      if (!match) {
        const code = Math.random().toString(36).slice(2, 8);
        const created = {
          match_code: code,
          creator_tg_id: playerId,
          creator_name: userName,
          creator_board: myBoard,
          creator_shots: createGrid(),
          opponent_tg_id: null,
          opponent_name: null,
          opponent_board: null,
          opponent_shots: createGrid(),
          turn_tg_id: playerId,
          status: "waiting",
          winner_tg_id: null
        };
        await upsertMatch(created);
        applyPvpMatch(created);
        startPvpPolling();
        hub.haptic("notification", "success");
      } else {
        match.opponent_tg_id = playerId;
        match.opponent_name = userName;
        match.opponent_board = myBoard;
        match.status = "active";
        match.turn_tg_id = match.creator_tg_id;
        await upsertMatch(match);
        applyPvpMatch(match);
        startPvpPolling();
        hub.haptic("notification", "success");
      }
    };

    container.querySelector("#sb-invite").onclick = () => {
      if (!match?.match_code) return;
      const appLink = `https://t.me/${BOT_USERNAME}/${APP_SHORT_NAME}?startapp=${encodeURIComponent("sb_" + match.match_code)}`;
      const shareUrl = `https://t.me/share/url?url=${encodeURIComponent(appLink)}&text=${encodeURIComponent("Го в «Морской бой»! Заходи по ссылке:")}`;
      if (hub.tg?.openTelegramLink) hub.tg.openTelegramLink(shareUrl);
      else prompt("Скопируйте ссылку и отправьте другу:", appLink);
    };

    container.querySelector("#sb-new").onclick = () => {
      if (mode === "bot") initBotMatch();
      else initPvpMatch();
    };

    if (invitedMatchCode) {
      mode = "pvp";
      const fleet = getInitialPlayerFleet();
      placedShips = fleet.ships;
      selectedShipIdx = -1;
      syncMyBoardFromPlaced();
      myShotsOnMe = createGrid();
      myShotsOnEnemy = createGrid();
      enemyBoard = createGrid();
      statusText = "Подключаемся к матчу Морского боя...";
      renderAll();
      fetchMatch(invitedMatchCode).then((found) => {
        if (!found) {
          initPvpMatch();
          statusText = "Матч не найден — создайте новый";
          renderAll();
          return;
        }
        applyPvpMatch(found);
        startPvpPolling();
      });
    } else {
      initBotMatch();
    }
  },

  unmount() {
    clearTimeout(this.botTimer);
    clearInterval(this.pollTimer);
  }
});
