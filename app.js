const STORAGE_KEY = "salaryEntries";

const defaultEntries = [
  { id: "d1", month: "2024-09", amount: 3150, notes: "Base salary" },
  { id: "d2", month: "2024-10", amount: 3250, notes: "Certification bonus" },
  { id: "d3", month: "2024-11", amount: 3200, notes: "" },
  { id: "d4", month: "2024-12", amount: 3800, notes: "Year-end bonus" },
  { id: "d5", month: "2025-01", amount: 3400, notes: "Promotion" },
  { id: "d6", month: "2025-02", amount: 3420, notes: "" },
];

const numberFmt = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const currencyFmt = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

const kpiGrid = document.getElementById("kpiGrid");
const salaryTable = document.getElementById("salaryTable");
const journalSearch = document.getElementById("journalSearch");
const yearFilter = document.getElementById("yearFilter");
const entryForm = document.getElementById("entryForm");
const monthInput = document.getElementById("monthInput");
const amountInput = document.getElementById("amountInput");
const notesInput = document.getElementById("notesInput");
const lastUpdated = document.getElementById("lastUpdated");
const downloadCsvBtn = document.getElementById("downloadCsv");

let incomeChart;
let quarterChart;
let entries = loadEntries();

function loadEntries() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    if (Array.isArray(saved) && saved.length) {
      return saved.sort((a, b) => a.month.localeCompare(b.month));
    }
  } catch (err) {
    console.warn("Unable to parse saved entries", err);
  }
  return [...defaultEntries];
}

function saveEntries() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
}

function formatMonthLabel(monthStr) {
  const date = new Date(`${monthStr}-01`);
  return new Intl.DateTimeFormat("en-US", { month: "short", year: "numeric" }).format(date);
}

function ensureMonthInputDefault() {
  const today = new Date();
  const month = String(today.getMonth() + 1).padStart(2, "0");
  monthInput.value = `${today.getFullYear()}-${month}`;
}

function populateYearFilter(selectedYear = yearFilter.value || "all") {
  const years = Array.from(new Set(entries.map((entry) => entry.month.slice(0, 4)))).sort();
  yearFilter.innerHTML =
    `<option value="all">All years</option>` +
    years.map((year) => `<option value="${year}">${year}</option>`).join("");

  yearFilter.value = Array.from(yearFilter.options).some((option) => option.value === selectedYear)
    ? selectedYear
    : "all";
}

function getEntriesForYear(year) {
  if (year === "all") return [...entries];
  return entries.filter((entry) => entry.month.startsWith(year));
}

function computeKpis(dataset) {
  if (!dataset.length) {
    return [
      { label: "Tracked months", value: "0", trend: 0 },
      { label: "Total income", value: currencyFmt.format(0), trend: 0 },
      { label: "Average pay", value: currencyFmt.format(0), trend: 0 },
      { label: "Best month", value: currencyFmt.format(0), trend: 0 },
    ];
  }

  const total = dataset.reduce((sum, entry) => sum + entry.amount, 0);
  const average = total / dataset.length;
  const peak = dataset.reduce((max, entry) => (entry.amount > max.amount ? entry : max), dataset[0]);

  const last = dataset[dataset.length - 1];
  const prev = dataset[dataset.length - 2];
  const delta = prev ? ((last.amount - prev.amount) / prev.amount) * 100 : 0;

  return [
    { label: "Tracked months", value: dataset.length.toString(), trend: 0 },
    { label: "Total income", value: currencyFmt.format(total), trend: delta },
    { label: "Average pay", value: currencyFmt.format(average), trend: 0 },
    { label: "Best month", value: `${formatMonthLabel(peak.month)} • ${currencyFmt.format(peak.amount)}`, trend: 0 },
  ];
}

function renderKpis(dataset) {
  const data = computeKpis(dataset);
  kpiGrid.innerHTML = "";

  data.forEach((item) => {
    const card = document.createElement("div");
    card.className = "kpi-card";

    const showTrend = item.trend !== 0;
    const trendClass = item.trend >= 0 ? "positive" : "negative";
    const trendTxt = showTrend
      ? `<span class="kpi-trend ${trendClass}">${item.trend >= 0 ? "▲" : "▼"} ${Math.abs(item.trend).toFixed(1)}%</span>`
      : `<span class="kpi-trend muted">—</span>`;

    card.innerHTML = `
      <span>${item.label}</span>
      <strong>${item.value}</strong>
      ${trendTxt}
    `;

    kpiGrid.appendChild(card);
  });
}

function toChartSeries(dataset) {
  return {
    labels: dataset.map((entry) => formatMonthLabel(entry.month)),
    values: dataset.map((entry) => entry.amount),
  };
}

function initIncomeChart() {
  const ctx = document.getElementById("incomeChart");
  incomeChart = new Chart(ctx, {
    type: "line",
    data: {
      labels: [],
      datasets: [
        {
          label: "Salary",
          data: [],
          borderColor: "#33d6c8",
          backgroundColor: "rgba(51, 214, 200, 0.15)",
          tension: 0.35,
          fill: true,
          pointRadius: 4,
        },
      ],
    },
    options: {
      plugins: { legend: { display: false } },
      scales: {
        x: { grid: { color: "rgba(255,255,255,0.05)" } },
        y: {
          grid: { color: "rgba(255,255,255,0.05)" },
          ticks: { callback: (value) => `$${numberFmt.format(value)}` },
        },
      },
    },
  });
}

function initQuarterChart() {
  const ctx = document.getElementById("quarterChart");
  quarterChart = new Chart(ctx, {
    type: "bar",
    data: {
      labels: [],
      datasets: [
        {
          label: "Quarter total",
          data: [],
          backgroundColor: "#ff8c42",
          borderRadius: 8,
        },
      ],
    },
    options: {
      plugins: { legend: { display: false } },
      scales: {
        x: { grid: { display: false } },
        y: {
          grid: { color: "rgba(255,255,255,0.08)" },
          ticks: { callback: (value) => `$${numberFmt.format(value)}` },
        },
      },
    },
  });
}

function updateIncomeChart(dataset) {
  const series = toChartSeries(dataset);
  incomeChart.data.labels = series.labels;
  incomeChart.data.datasets[0].data = series.values;
  incomeChart.update();
}

function updateQuarterChart(dataset) {
  const quarterMap = dataset.reduce((acc, entry) => {
    const date = new Date(`${entry.month}-01`);
    const quarter = Math.floor(date.getMonth() / 3) + 1;
    const label = `Q${quarter} ${date.getFullYear()}`;
    acc[label] = (acc[label] || 0) + entry.amount;
    return acc;
  }, {});

  const labels = Object.keys(quarterMap);
  const values = labels.map((label) => quarterMap[label]);

  quarterChart.data.labels = labels;
  quarterChart.data.datasets[0].data = values;
  quarterChart.update();
}

function renderTable(dataset, searchTerm) {
  if (!dataset.length) {
    salaryTable.innerHTML = `
      <tr>
        <td colspan="5" class="empty-state">No salary entries for this selection yet.</td>
      </tr>
    `;
    return;
  }

  const normalised = searchTerm.trim().toLowerCase();
  const rows = dataset
    .filter((entry) => {
      if (!normalised) return true;
      return (
        formatMonthLabel(entry.month).toLowerCase().includes(normalised) ||
        (entry.notes || "").toLowerCase().includes(normalised)
      );
    })
    .map((entry, idx, arr) => {
      const prev = arr[idx - 1];
      const delta = prev ? entry.amount - prev.amount : 0;
      return { ...entry, delta };
    });

  if (!rows.length) {
    salaryTable.innerHTML = `
      <tr>
        <td colspan="5" class="empty-state">No entries match your search.</td>
      </tr>
    `;
    return;
  }

  salaryTable.innerHTML = rows
    .map((row) => {
      const deltaSign = row.delta > 0 ? "+" : "";
      const deltaClass = row.delta >= 0 ? "positive" : "negative";
      const deltaText =
        row.delta === 0
          ? "—"
          : `<span class="${deltaClass}">${deltaSign}${currencyFmt.format(Math.abs(row.delta))}</span>`;
      return `
        <tr>
          <td>${formatMonthLabel(row.month)}</td>
          <td>${currencyFmt.format(row.amount)}</td>
          <td>${deltaText}</td>
          <td>${row.notes || "—"}</td>
          <td>
            <button class="delete-btn" data-id="${row.id}">Remove</button>
          </td>
        </tr>
      `;
    })
    .join("");
}

function refreshDashboard() {
  const currentYear = yearFilter.value;
  const dataset = getEntriesForYear(currentYear);
  dataset.sort((a, b) => a.month.localeCompare(b.month));

  renderKpis(dataset);
  updateIncomeChart(dataset);
  updateQuarterChart(dataset);
  renderTable(dataset, journalSearch.value);
}

function addEntry(event) {
  event.preventDefault();
  const month = monthInput.value;
  const amount = Number(amountInput.value);
  const notes = notesInput.value.trim();

  if (!month || !amount) return;

  const existing = entries.findIndex((entry) => entry.month === month);
  const newEntry = {
    id: crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}`,
    month,
    amount,
    notes,
  };

  if (existing >= 0) {
    entries[existing] = newEntry;
  } else {
    entries.push(newEntry);
  }

  entries.sort((a, b) => a.month.localeCompare(b.month));
  saveEntries();
  const preferredYear = yearFilter.value === "all" ? "all" : month.slice(0, 4);
  populateYearFilter(preferredYear);

  refreshDashboard();
  entryForm.reset();
  ensureMonthInputDefault();
}

function deleteEntry(id) {
  entries = entries.filter((entry) => entry.id !== id);
  saveEntries();
  populateYearFilter(yearFilter.value);
  refreshDashboard();
}

function exportCsv() {
  const dataset = getEntriesForYear(yearFilter.value);
  if (!dataset.length) return;

  const rows = [
    ["Month", "Salary", "Notes"],
    ...dataset.map((entry) => [
      formatMonthLabel(entry.month),
      entry.amount,
      entry.notes || "",
    ]),
  ];

  const csv = rows
    .map((row) =>
      row
        .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
        .join(",")
    )
    .join("\n");

  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  const suffix = yearFilter.value === "all" ? "all-years" : yearFilter.value;
  link.download = `salary-${suffix}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function wireEvents() {
  entryForm.addEventListener("submit", addEntry);
  yearFilter.addEventListener("change", refreshDashboard);
  journalSearch.addEventListener("input", () => refreshDashboard());
  downloadCsvBtn.addEventListener("click", exportCsv);

  salaryTable.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-id]");
    if (!button) return;
    deleteEntry(button.dataset.id);
  });
}

function init() {
  ensureMonthInputDefault();
  populateYearFilter();

  lastUpdated.textContent = new Date().toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  initIncomeChart();
  initQuarterChart();
  wireEvents();
  refreshDashboard();
}

init();

