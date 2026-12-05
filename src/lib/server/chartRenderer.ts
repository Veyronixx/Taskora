import { ChartJSNodeCanvas } from "chartjs-node-canvas";

// Design tokens — harus sama persis dengan monthlyReport.ts
export const COLORS = {
  bg: "#F8FAFC",
  card: "#FFFFFF",
  border: "#E5E7EB",
  title: "#1B2124",
  subtitle: "#6B7280",
  income: "#2E8A5C",
  expense: "#C0453B",
  warning: "#F59E0B",
  blue: "#3F6FB5",
  purple: "#8B5CF6",
};

// Rupiah denomination hues first, so charts match the app.
const PALETTE = ["#c8463f", "#3f6fb5", "#3e9a6a", "#8a5bb8", "#9b6b3a", "#d9a54a", "#5e8f9e", "#b0637f", "#6b716b", "#7d8f3a"];

const FONT_FAMILY = "Segoe UI, Arial, sans-serif";

function makeCanvas(width: number, height: number) {
  return new ChartJSNodeCanvas({
    width,
    height,
    backgroundColour: COLORS.card,
    chartCallback: (ChartJS) => {
      ChartJS.defaults.font.family = FONT_FAMILY;
      ChartJS.defaults.color = COLORS.subtitle;
    },
  });
}

export async function renderPieChart(labels: string[], data: number[], title: string): Promise<Buffer> {
  const canvas = makeCanvas(560, 360);
  return canvas.renderToBuffer({
    type: "pie",
    data: {
      labels,
      datasets: [{ data, backgroundColor: PALETTE.slice(0, labels.length), borderColor: COLORS.card, borderWidth: 2 }],
    },
    options: {
      plugins: {
        title: { display: true, text: title, font: { size: 15, weight: "bold" }, color: COLORS.title, padding: { bottom: 12 } },
        legend: { position: "right", labels: { font: { size: 11 }, boxWidth: 12, padding: 10 } },
      },
      layout: { padding: 8 },
    },
  } as any);
}

export async function renderGroupedBarChart(
  labels: string[],
  datasets: { label: string; data: number[]; color: string }[],
  title: string,
  horizontal = false,
): Promise<Buffer> {
  const canvas = makeCanvas(560, 360);
  return canvas.renderToBuffer({
    type: "bar",
    data: { labels, datasets: datasets.map((d) => ({ label: d.label, data: d.data, backgroundColor: d.color, borderRadius: 4 })) },
    options: {
      indexAxis: horizontal ? "y" : "x",
      plugins: {
        title: { display: true, text: title, font: { size: 15, weight: "bold" }, color: COLORS.title, padding: { bottom: 12 } },
        legend: { display: datasets.length > 1, labels: { font: { size: 11 } } },
      },
      scales: {
        x: { grid: { color: COLORS.border, display: !horizontal }, ticks: { font: { size: 10 } } },
        y: { grid: { color: COLORS.border, display: horizontal }, ticks: { font: { size: 10 } }, beginAtZero: true },
      },
      layout: { padding: 8 },
    },
  } as any);
}

export async function renderLineChart(labels: string[], data: number[], title: string): Promise<Buffer> {
  const canvas = makeCanvas(900, 360);
  return canvas.renderToBuffer({
    type: "line",
    data: {
      labels,
      datasets: [{
        label: "Pengeluaran",
        data,
        borderColor: COLORS.blue,
        backgroundColor: "rgba(63,111,181,0.14)",
        fill: true,
        tension: 0.35,
        pointRadius: 2,
        pointBackgroundColor: COLORS.blue,
        borderWidth: 2,
      }],
    },
    options: {
      plugins: {
        title: { display: true, text: title, font: { size: 15, weight: "bold" }, color: COLORS.title, padding: { bottom: 12 } },
        legend: { display: false },
      },
      scales: {
        x: { grid: { display: false }, ticks: { font: { size: 10 } } },
        y: { grid: { color: COLORS.border }, ticks: { font: { size: 10 } }, beginAtZero: true },
      },
      layout: { padding: 8 },
    },
  } as any);
}