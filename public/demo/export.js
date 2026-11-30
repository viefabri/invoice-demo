import {
  CLOSING_OPTIONS,
  ROUNDING_OPTIONS,
  downloadCsv,
  getState,
  monthLabel,
  optionLabel,
  taxCsvLabel,
  toCsv,
} from "./core.js";
import { $, h, renderShell, showStatus } from "./ui.js";

renderShell("export");
const state = getState();

const nameOf = (id) => (state.clients.find((c) => c.id === id) || { name: "" }).name;

/**
 * 書き出す3つのファイル。行は画面の表と同じ欄の並びにする。
 * 月は「2026年12月」の形で書く（「2026-12」だと表計算が日付に変えてしまうため）。
 */
const FILES = [
  {
    file: "取引先の一覧.csv",
    title: "取引先の一覧",
    rows: () => [
      ["取引先の名前", "宛名", "送り先のメール", "写しのメール", "毎月の金額（税抜）", "消費税", "毎月の内容", "締め日", "端数の決まり", "始めた月", "やめた月"],
      ...state.clients.map((c) => [
        c.name, c.addressee, c.email, c.cc, c.monthly, taxCsvLabel(c.monthlyTax), c.monthlyNote,
        optionLabel(CLOSING_OPTIONS, c.closing), optionLabel(ROUNDING_OPTIONS, c.rounding), monthLabel(c.start), c.end ? monthLabel(c.end) : "",
      ]),
    ],
  },
  {
    file: "今月の請求の一覧.csv",
    title: "今月の請求の一覧",
    rows: () => [
      ["書いた日", "請求する月", "相手", "内容", "金額（税抜）", "消費税"],
      ...state.entries.map((e) => [e.createdAt, monthLabel(e.month), nameOf(e.clientId), e.content, e.amount, taxCsvLabel(e.tax)]),
    ],
  },
  {
    file: "請求の記録.csv",
    title: "請求の記録",
    rows: () => [
      ["請求する月", "取引先", "請求額（税込）", "税抜の小計", "消費税額", "先月との差"],
      ...[...state.history]
        .sort((a, b) => a.month.localeCompare(b.month))
        .map((r) => [monthLabel(r.month), nameOf(r.clientId), r.total, r.subtotal, r.tax, r.diff]),
    ],
  },
];

$("#list").replaceChildren(
  ...FILES.map((f) =>
    h(
      "section",
      { class: "d-card" },
      h("h2", { style: "margin-top:0" }, f.title),
      h("p", { class: "d-sub" }, `${f.file}（UTF-8・表計算で開けます）`),
      h(
        "button",
        {
          type: "button",
          class: "d-btn small",
          "data-file": f.file,
          onclick: () => {
            const rows = f.rows();
            downloadCsv(f.file, toCsv(rows));
            showStatus($("#done"), `保存しました: ${f.file}（${rows.length - 1}行）`);
          },
        },
        `${f.title}を保存する`,
      ),
    ),
  ),
);
