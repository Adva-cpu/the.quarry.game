GameHub.register({
  id: "speed_tap",
  icon: "⚡",
  title: "10-сек спринт",
  desc: "Сделай максимум тапов за 10 секунд",
  interval: null,

  mount(container, hub) {
    container.innerHTML = `
      <div style="flex-grow:1; display:flex; flex-direction:column; align-items:center; justify-content:center; padding:16px;">
        <div id="st-timer" style="font-size:22px; font-weight:700; color:#888; margin-bottom:20px;">10.0 сек</div>
        <div id="st-btn" style="width:190px; height:190px; border-radius:50%; background:var(--tg-theme-button-color, #2ea6ff); color:#fff; display:flex; flex-direction:column; align-items:center; justify-content:center; font-size:48px; font-weight:800; box-shadow:0 10px 30px rgba(46,166,255,0.35);">
          <span id="st-count">0</span>
          <span id="st-label" style="font-size:14px; font-weight:500; margin-top:4px;">ЖМИ!</span>
        </div>
        <div style="margin-top:24px; font-size:14px; color:#888;">Первый тап запускает таймер</div>
      </div>
    `;

    let state = "READY";
    let count = 0;
    const btn = container.querySelector("#st-btn");
    const countEl = container.querySelector("#st-count");
    const timerEl = container.querySelector("#st-timer");
    const labelEl = container.querySelector("#st-label");

    btn.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      if (state === "DONE") {
        state = "READY"; count = 0;
        countEl.textContent = "0"; timerEl.textContent = "10.0 сек"; labelEl.textContent = "ЖМИ!";
        hub.haptic("impact", "light");
        return;
      }
      if (state === "READY") {
        state = "RUNNING";
        labelEl.textContent = "БЫСТРЕЕ!";
        const startTs = performance.now();
        this.interval = setInterval(() => {
          const left = Math.max(0, 10 - (performance.now() - startTs) / 1000);
          timerEl.textContent = left.toFixed(1) + " сек";
          if (left <= 0) {
            clearInterval(this.interval);
            state = "DONE";
            labelEl.textContent = "ЕЩЁ РАЗ";
            hub.saveScore("speed_tap", count);
            hub.haptic("notification", "success");
          }
        }, 50);
      }
      if (state === "RUNNING") {
        count++;
        countEl.textContent = count;
        hub.haptic("impact", "light");
      }
    });
  },

  unmount() {
    clearInterval(this.interval);
  }
});
