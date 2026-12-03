GameHub.register({
  id: "bulls_cows",
  icon: "🐂",
  title: "Быки и коровы",
  desc: "Угадай 4 цифры: против бота или друга по ссылке",
  pollTimer: null,

  mount(container, hub, invitedMatchCode = null) {
    container.innerHTML = `
      <style>
        .bc-wrap { width:100%; max-width:440px; margin:0 auto; padding:0 16px 24px; display:flex; flex-direction:column; gap:12px; }
        .bc-mode-switch { display:grid; grid-template-columns:1fr 1fr; gap:8px; }
        .bc-mode-btn { padding:10px; border-radius:12px; border:1px solid rgba(150,150,150,0.25); background:var(--tg-theme-secondary-bg-color, #1e1e1e); color:var(--tg-theme-text-color, #ffffff); font-size:14px; font-weight:600; cursor:pointer; }
        .bc-mode-btn.active { background:var(--tg-theme-button-color, #2ea6ff); color:var(--tg-theme-button-text-color, #ffffff); border-color:transparent; }
        .bc-box { background:var(--tg-theme-secondary-bg-color, #1e1e1e); border-radius:14px; padding:12px 14px; font-size:14px; line-height:1.4; }
        .bc-status { font-weight:600; color:#2ecc71; margin-bottom:4px; }
        .bc-slots { display:flex; justify-content:center; gap:10px; margin:6px 0; }
        .bc-slot { width:48px; height:56px; border-radius:12px; background:var(--tg-theme-secondary-bg-color, #222222); border:2px solid rgba(150,150,150,0.3); display:flex; align-items:center; justify-content:center; font-size:26px; font-weight:800; }
        .bc-keypad { display:grid; grid-template-columns:repeat(5, 1fr); gap:8px; }
        .bc-key { height:46px; border-radius:10px; border:none; background:var(--tg-theme-secondary-bg-color, #262626); color:var(--tg-theme-text-color, #ffffff); font-size:18px; font-weight:700; cursor:pointer; }
        .bc-key:disabled { opacity:0.3; cursor:default; }
        .bc-actions { display:grid; grid-template-columns:1fr 1fr; gap:8px; }
        .bc-btn { padding:12px; border-radius:12px; border:none; font-size:14px; font-weight:700; cursor:pointer; background:var(--tg-theme-button-color, #2ea6ff); color:var(--tg-theme-button-text-color, #ffffff); }
        .bc-btn.secondary { background:var(--tg-theme-secondary-bg-color, #2a2a2a); color:var(--tg-theme-text-color, #ffffff); }
        .bc-btn.invite { grid-column:span 2; background:#2ecc71; color:#0b1f12; }
        .bc-history { display:flex; flex-direction:column; gap:6px; max-height:210px; overflow-y:auto; }
        .bc-row { background:var(--tg-theme-secondary-bg-color, #1e1e1e); border-radius:10px; padding:8px 12px; display:flex; justify-content:space-between; align-items:center; font-size:14px; }
        .bc-guess-code { font-weight:800; letter-spacing:3px; font-size:16px; }
      </style>
      <div class="bc-wrap">
        <div class="bc-mode-switch">
          <button id="bc-mode-bot" class="bc-mode-btn active">🤖 Против бота</button>
          <button id="bc-mode-pvp" class="bc-mode-btn">👥 Против друга</button>
        </div>
        <div class="bc-box">
          <div class="bc-status" id="bc-status">Загрузка...</div>
          <div id="bc-subinfo">Цифры в числе не повторяются.</div>
        </div>
        <div class="bc-slots">
          <div class="bc-slot"></div>
          <div class="bc-slot"></div>
          <div class="bc-slot"></div>
          <div class="bc-slot"></div>
        </div>
        <div class="bc-keypad" id="bc-keypad"></div>
        <div class="bc-actions">
          <button class="bc-btn secondary" id="bc-backspace">← Стереть</button>
          <button class="bc-btn" id="bc-submit">Подтвердить</button>
          <button class="bc-btn invite" id="bc-invite" style="display:none;">📩 Пригласить друга в этот матч</button>
          <button class="bc-btn secondary" id="bc-new" style="grid-column:span 2;">🔄 Новая игра</button>
        </div>
        <div class="bc-history" id="bc-history"></div>
      </div>
    `;

    const { SUPABASE_URL, SUPABASE_ANON_KEY, BOT_USERNAME, APP_SHORT_NAME } = hub.config;
    const playerId = hub.player.id;
    const userName = hub.player.name;

    let mode = "bot";
    let digits = [];
    let botSecret = "";
    let botHistory = [];
    let botFinished = false;
    let match = null;
    let phase = "guess";
    let statusText = "";
    let subText = "";

    const generateSecret = () => {
      const pool = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"];
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
      return pool.slice(0, 4).join("");
    };

    const calcBC = (secret, guess) => {
      let bulls = 0;
      let cows = 0;
      for (let i = 0; i < 4; i++) {
        if (guess[i] === secret[i]) bulls++;
        else if (secret.includes(guess[i])) cows++;
      }
      return { bulls, cows };
    };

    const renderKeypad = () => {
      const kp = container.querySelector("#bc-keypad");
      kp.innerHTML = "";
      for (let d = 0; d <= 9; d++) {
        const s = String(d);
        const btn = document.createElement("button");
        btn.className = "bc-key";
        btn.textContent = s;
        btn.disabled = digits.includes(s) || digits.length >= 4;
        btn.onclick = () => {
          if (digits.length < 4 && !digits.includes(s)) {
            digits.push(s);
            hub.haptic("impact", "light");
            renderUI();
          }
        };
        kp.appendChild(btn);
      }
    };

    const renderUI = () => {
      container.querySelectorAll(".bc-slot").forEach((slot, idx) => {
        slot.textContent = digits[idx] || "";
      });
      container.querySelector("#bc-mode-bot").classList.toggle("active", mode === "bot");
      container.querySelector("#bc-mode-pvp").classList.toggle("active", mode === "pvp");
      container.querySelector("#bc-status").textContent = statusText;
      container.querySelector("#bc-subinfo").textContent = subText;
      container.querySelector("#bc-invite").style.display = (mode === "pvp" && match?.match_code) ? "block" : "none";

      renderKeypad();

      const histEl = container.querySelector("#bc-history");
      histEl.innerHTML = "";
      const list = mode === "bot" ? botHistory : (match?.history || []);
      for (let i = list.length - 1; i >= 0; i--) {
        const item = list[i];
        const row = document.createElement("div");
        row.className = "bc-row";
        const who = mode === "pvp" ? `<span style="opacity:0.7;">${item.byName}:</span> ` : "";
        row.innerHTML = `
          <div>${who}<span class="bc-guess-code">${item.guess}</span></div>
          <div>🐂 <b>${item.bulls}</b> &nbsp; 🐄 <b>${item.cows}</b></div>
        `;
        histEl.appendChild(row);
      }
    };

    const fetchMatch = async (code) => {
      if (!SUPABASE_URL.startsWith("http")) return null;
      const res = await fetch(
        `${SUPABASE_URL}/rest/v1/bc_matches?match_code=eq.${encodeURIComponent(code)}&select=*`,
        { headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` } }
      );
      const rows = await res.json();
      return Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
    };

    const upsertMatch = async (m) => {
      if (!SUPABASE_URL.startsWith("http")) return;
      m.updated_at = new Date().toISOString();
      await fetch(`${SUPABASE_URL}/rest/v1/bc_matches?on_conflict=match_code`, {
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

    const startPolling = () => {
      clearInterval(this.pollTimer);
      this.pollTimer = setInterval(async () => {
        if (hub.activeGameId !== "bulls_cows" || mode !== "pvp" || !match?.match_code) return;
        const fresh = await fetchMatch(match.match_code);
        if (fresh && JSON.stringify(fresh) !== JSON.stringify(match)) {
          syncMatch(fresh);
        }
      }, 3000);
    };

    const syncMatch = (m) => {
      match = m;
      if (!m) return;

      if (m.status === "finished") {
        phase = "done";
        const iWon = m.winner_tg_id === playerId;
        statusText = iWon ? "🏆 Вы победили в дуэли!" : "Победил соперник";
        subText = `Ваше число: ${m.creator_tg_id === playerId ? m.creator_secret : m.opponent_secret}`;
        renderUI();
        return;
      }

      const isCreator = m.creator_tg_id === playerId;
      if (!isCreator && !m.opponent_tg_id) {
        m.opponent_tg_id = playerId;
        m.opponent_name = userName;
        upsertMatch(m);
      }

      const mySecret = isCreator ? m.creator_secret : m.opponent_secret;
      if (!mySecret) {
        phase = "set_secret";
        statusText = "Загадайте своё 4-значное число для друга";
        subText = "Соперник будет пытаться угадать именно его.";
        renderUI();
        return;
      }

      if (m.status === "waiting" || !m.opponent_secret) {
        phase = "wait_secret";
        statusText = "Ждём, когда второй игрок загадает число";
        subText = `Код матча: ${m.match_code}. Нажмите «Пригласить друга».`;
        renderUI();
        return;
      }

      phase = "guess";
      const isMyTurn = m.turn_tg_id === playerId;
      statusText = isMyTurn ? "Ваш ход! Введите 4 цифры" : "Ход соперника — ждём...";
      subText = `Соперник: ${isCreator ? (m.opponent_name || "Игрок 2") : m.creator_name}`;
      renderUI();
    };

    const startBot = () => {
      clearInterval(this.pollTimer);
      mode = "bot";
      botSecret = generateSecret();
      botHistory = [];
      botFinished = false;
      digits = [];
      phase = "guess";
      statusText = "Бот загадал 4 разные цифры. Угадай!";
      subText = "Бык — цифра на своём месте, корова — в числе, но на другом.";
      renderUI();
    };

    const startPvpSetup = () => {
      clearInterval(this.pollTimer);
      mode = "pvp";
      match = null;
      digits = [];
      phase = "set_secret";
      statusText = "Загадайте своё 4-значное число для создания матча";
      subText = "После подтверждения появится кнопка приглашения друга.";
      renderUI();
    };

    container.querySelector("#bc-mode-bot").onclick = startBot;
    container.querySelector("#bc-mode-pvp").onclick = startPvpSetup;
    container.querySelector("#bc-backspace").onclick = () => {
      if (digits.length) {
        digits.pop();
        hub.haptic("impact", "light");
        renderUI();
      }
    };
    container.querySelector("#bc-new").onclick = () => {
      if (mode === "bot") startBot();
      else startPvpSetup();
    };
    container.querySelector("#bc-invite").onclick = () => {
      if (!match?.match_code) return;
      const appLink = `https://t.me/${BOT_USERNAME}/${APP_SHORT_NAME}?startapp=${encodeURIComponent("bc_" + match.match_code)}`;
      const shareUrl = `https://t.me/share/url?url=${encodeURIComponent(appLink)}&text=${encodeURIComponent("Го сыграем в «Быки и коровы»! Заходи по ссылке:")}`;
      if (hub.tg?.openTelegramLink) hub.tg.openTelegramLink(shareUrl);
      else prompt("Скопируйте ссылку и отправьте другу:", appLink);
    };

    container.querySelector("#bc-submit").onclick = async () => {
      if (digits.length !== 4) return;
      const code = digits.join("");
      digits = [];

      if (mode === "bot") {
        if (botFinished) {
          startBot();
          return;
        }
        const res = calcBC(botSecret, code);
        botHistory.push({ guess: code, bulls: res.bulls, cows: res.cows, byName: userName });
        if (res.bulls === 4) {
          botFinished = true;
          const pts = Math.max(10, 105 - botHistory.length * 5);
          statusText = `🎉 Угадали за ${botHistory.length} ход(ов)! +${pts} к рейтингу`;
          subText = "Нажмите «Подтвердить» или «Новая игра» для реванша.";
          hub.saveScore("bulls_cows", pts);
          hub.haptic("notification", "success");
        } else {
          statusText = `Результат: ${res.bulls} бык(а), ${res.cows} коров(ы)`;
          hub.haptic("impact", "medium");
        }
        renderUI();
        return;
      }

      if (!match) {
        const matchCode = Math.random().toString(36).slice(2, 8);
        const created = {
          match_code: matchCode,
          creator_tg_id: playerId,
          creator_name: userName,
          creator_secret: code,
          opponent_tg_id: null,
          opponent_name: null,
          opponent_secret: null,
          turn_tg_id: playerId,
          status: "waiting",
          winner_tg_id: null,
          history: []
        };
        await upsertMatch(created);
        syncMatch(created);
        startPolling();
        hub.haptic("notification", "success");
        return;
      }

      const isCreator = match.creator_tg_id === playerId;
      if (phase === "set_secret") {
        if (isCreator) match.creator_secret = code;
        else match.opponent_secret = code;

        if (match.creator_secret && match.opponent_secret) {
          match.status = "active";
          match.turn_tg_id = match.creator_tg_id;
        }
        await upsertMatch(match);
        syncMatch(match);
        hub.haptic("notification", "success");
        return;
      }

      if (phase === "guess" && match.turn_tg_id === playerId) {
        const targetSecret = isCreator ? match.opponent_secret : match.creator_secret;
        const res = calcBC(targetSecret, code);
        match.history.push({ guess: code, bulls: res.bulls, cows: res.cows, byName: userName });

        if (res.bulls === 4) {
          match.status = "finished";
          match.winner_tg_id = playerId;
          const winPts = Math.max(20, 120 - match.history.length * 4);
          hub.saveScore("bulls_cows", winPts);
          hub.haptic("notification", "success");
        } else {
          match.turn_tg_id = isCreator ? match.opponent_tg_id : match.creator_tg_id;
          hub.haptic("impact", "medium");
        }
        await upsertMatch(match);
        syncMatch(match);
      }
    };

    if (invitedMatchCode) {
      mode = "pvp";
      statusText = "Подключаемся к матчу...";
      renderUI();
      fetchMatch(invitedMatchCode).then((found) => {
        if (!found) {
          statusText = "Матч не найден — загадайте число для нового";
          renderUI();
          return;
        }
        syncMatch(found);
        startPolling();
      });
    } else {
      startBot();
    }
  },

  unmount() {
    clearInterval(this.pollTimer);
  }
});
