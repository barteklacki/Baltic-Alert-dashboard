const DATA_ENDPOINT_URL = "https://script.google.com/macros/s/AKfycbx_g_LGO88B4v5EZZOX_wBt_9F-2_5sjW7G6fos5HVY1XmkkbmX_0aYushdLaGaSEPPtg/exec";
const AUTO_REFRESH_MS = 30000;

const state = {
  allData: [],
  filteredData: [],
  selectedRange: "1h",
  charts: {
    temperature: null,
    ph: null,
    tds: null,
    clarity: null,
  },
};

const ui = {
  statusText: document.getElementById("statusText"),
  dataRows: document.getElementById("dataRows"),
  customRange: document.getElementById("customRange"),
  fromDate: document.getElementById("fromDate"),
  toDate: document.getElementById("toDate"),
  applyCustomRangeBtn: document.getElementById("applyCustomRangeBtn"),
  refreshBtn: document.getElementById("refreshBtn"),
  presetButtons: document.querySelectorAll(".preset-btn"),
};

function setStatus(message) {
  ui.statusText.textContent = message;
}

function toNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function parseDate(value) {
  if (!value) {
    return null;
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function normalizeKeys(row) {
  const keys = Object.keys(row).reduce((acc, key) => {
    acc[key.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")] = row[key];
    return acc;
  }, {});

  const timeRaw = keys.czas ?? keys.time ?? keys.timestamp;
  const temperatureRaw = keys.temperatura ?? keys.temperature;
  const phRaw = keys.ph;
  const tdsRaw = keys.tds;
  const clarityRaw = keys.przejrzystosc ?? keys.przejrzystosc ?? keys.clarity;
  const latitudeRaw = keys.szerokosc ?? keys.latitude ?? keys.lat;
  const longitudeRaw = keys.dlugosc ?? keys.longitude ?? keys.lon ?? keys.lng;

  const timestamp = parseDate(timeRaw);
  if (!timestamp) {
    return null;
  }

  return {
    time: timestamp,
    temperatura: toNumber(temperatureRaw),
    ph: toNumber(phRaw),
    tds: toNumber(tdsRaw),
    przejrzystosc: toNumber(clarityRaw),
    szerokosc: toNumber(latitudeRaw),
    dlugosc: toNumber(longitudeRaw),
  };
}

function formatDate(date) {
  return date.toLocaleString("pl-PL");
}

function getRangeBounds() {
  const now = new Date();
  if (state.selectedRange === "1h") {
    return { from: new Date(now.getTime() - 60 * 60 * 1000), to: now };
  }
  if (state.selectedRange === "24h") {
    return { from: new Date(now.getTime() - 24 * 60 * 60 * 1000), to: now };
  }
  if (state.selectedRange === "7d") {
    return { from: new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000), to: now };
  }
  if (state.selectedRange === "custom") {
    const from = parseDate(ui.fromDate.value);
    const to = parseDate(ui.toDate.value);
    return { from, to };
  }
  return { from: null, to: null };
}

function applyTimeFilter() {
  const { from, to } = getRangeBounds();
  if (!from || !to) {
    state.filteredData = [];
    return;
  }

  state.filteredData = state.allData.filter((entry) => entry.time >= from && entry.time <= to);
}

function createChart(canvasId, label, values, color) {
  const ctx = document.getElementById(canvasId);
  return new Chart(ctx, {
    type: "line",
    data: {
      labels: state.filteredData.map((item) => formatDate(item.time)),
      datasets: [
        {
          label,
          data: values,
          borderColor: color,
          backgroundColor: color + "22",
          borderWidth: 2,
          pointRadius: 1.6,
          tension: 0.2,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        x: {
          ticks: { maxTicksLimit: 8 },
        },
        y: {
          beginAtZero: false,
        },
      },
      plugins: {
        legend: { display: true },
      },
    },
  });
}

function renderCharts() {
  if (state.charts.temperature) {
    Object.values(state.charts).forEach((chart) => chart.destroy());
  }

  state.charts.temperature = createChart(
    "temperatureChart",
    "Temperatura [°C]",
    state.filteredData.map((item) => item.temperatura),
    "#ef4444"
  );
  state.charts.ph = createChart(
    "phChart",
    "pH",
    state.filteredData.map((item) => item.ph),
    "#3b82f6"
  );
  state.charts.tds = createChart(
    "tdsChart",
    "TDS [ppm]",
    state.filteredData.map((item) => item.tds),
    "#10b981"
  );
  state.charts.clarity = createChart(
    "clarityChart",
    "Przejrzystość",
    state.filteredData.map((item) => item.przejrzystosc),
    "#8b5cf6"
  );
}

function formatValue(value) {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "-";
  }
  return value;
}

function renderTable() {
  if (!state.filteredData.length) {
    ui.dataRows.innerHTML = '<tr><td colspan="7">Brak danych dla wybranego zakresu.</td></tr>';
    return;
  }

  ui.dataRows.innerHTML = state.filteredData
    .map(
      (item) => `
      <tr>
        <td>${formatDate(item.time)}</td>
        <td>${formatValue(item.temperatura)}</td>
        <td>${formatValue(item.ph)}</td>
        <td>${formatValue(item.tds)}</td>
        <td>${formatValue(item.przejrzystosc)}</td>
        <td>${formatValue(item.szerokosc)}</td>
        <td>${formatValue(item.dlugosc)}</td>
      </tr>
    `
    )
    .join("");
}

function render() {
  applyTimeFilter();
  renderCharts();
  renderTable();
  setStatus(`Załadowano rekordów: ${state.allData.length}. W zakresie: ${state.filteredData.length}.`);
}

async function fetchData() {
  if (DATA_ENDPOINT_URL === "PASTE_YOUR_APPS_SCRIPT_WEBAPP_URL_HERE") {
    setStatus("Wklej URL Web App z Apps Script w app.js (DATA_ENDPOINT_URL).");
    return;
  }

  setStatus("Pobieranie danych...");

  try {
    const response = await fetch(DATA_ENDPOINT_URL, { cache: "no-store" });
    if (!response.ok) {
      throw new Error(`Błąd HTTP: ${response.status}`);
    }

    const payload = await response.json();
    const rows = Array.isArray(payload) ? payload : payload.data;
    if (!Array.isArray(rows)) {
      throw new Error("Endpoint nie zwraca tablicy rekordów.");
    }

    const parsed = rows
      .map(normalizeKeys)
      .filter(Boolean)
      .sort((a, b) => a.time - b.time);

    state.allData = parsed;
    render();
  } catch (error) {
    setStatus(`Nie udało się pobrać danych: ${error.message}`);
  }
}

function setPresetButtonsState() {
  ui.presetButtons.forEach((button) => {
    button.classList.toggle("active", button.dataset.range === state.selectedRange);
  });
}

function onSelectRange(range) {
  state.selectedRange = range;
  ui.customRange.classList.toggle("visible", range === "custom");
  setPresetButtonsState();
  render();
}

function initCustomDateDefaults() {
  const now = new Date();
  const oneDayBefore = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  ui.fromDate.value = oneDayBefore.toISOString().slice(0, 16);
  ui.toDate.value = now.toISOString().slice(0, 16);
}

function registerEvents() {
  ui.presetButtons.forEach((button) => {
    button.addEventListener("click", () => onSelectRange(button.dataset.range));
  });

  ui.applyCustomRangeBtn.addEventListener("click", () => {
    if (state.selectedRange !== "custom") {
      onSelectRange("custom");
      return;
    }
    render();
  });

  ui.refreshBtn.addEventListener("click", fetchData);
}

function startAutoRefresh() {
  setInterval(fetchData, AUTO_REFRESH_MS);
}

function init() {
  initCustomDateDefaults();
  registerEvents();
  setPresetButtonsState();
  fetchData();
  startAutoRefresh();
}

init();
