import { commit, getState, monthLabel, num } from "./core.js";
import { $, h, renderShell, showStatus } from "./ui.js";

renderShell("entries");
const state = getState();
// 消す前にもう一度確かめる行の id（1行だけ）
let confirming = null;

function sortedEntries() {
  return state.entries
    .map((e, i) => ({ e, i }))
    .sort((a, b) => a.e.month.localeCompare(b.e.month) || a.e.createdAt.localeCompare(b.e.createdAt) || a.i - b.i)
    .map((x) => x.e);
}

function actionCell(e, name) {
  if (confirming === e.id) {
    return h(
      "td",
      { class: "act" },
      h(
        "div",
        { class: "btns" },
        h("button", { type: "button", class: "d-btn small", "aria-label": `本当に消す: ${name}の「${e.content}」`, onclick: () => remove(e) }, "本当に消す"),
        h("button", { type: "button", class: "d-btn small ghost", onclick: () => { confirming = null; render(); } }, "やめる"),
      ),
    );
  }
  return h(
    "td",
    { class: "act" },
    h(
      "button",
      {
        type: "button",
        class: "d-btn small ghost",
        "aria-label": `${name}の「${e.content}」を消す`,
        onclick: () => { confirming = e.id; $("#done").hidden = true; render(); },
      },
      "消す",
    ),
  );
}

function remove(e) {
  state.entries = state.entries.filter((x) => x.id !== e.id);
  confirming = null;
  commit();
  render();
  showStatus($("#done"), "消しました。");
}

function render() {
  const list = $("#list");
  const entries = sortedEntries();
  $("#count").textContent = `${entries.length}行`;
  if (entries.length === 0) {
    list.replaceChildren(h("p", { class: "d-card" }, "まだ記録がありません。「1行記録する」から入れます。"));
    return;
  }
  const nameOf = (id) => (state.clients.find((c) => c.id === id) || { name: "（取引先がありません）" }).name;
  list.replaceChildren(
    h(
      "table",
      { class: "d-table" },
      h(
        "thead",
        {},
        h(
          "tr",
          {},
          h("th", {}, "書いた日"),
          h("th", {}, "請求する月"),
          h("th", {}, "相手"),
          h("th", {}, "内容"),
          h("th", { class: "num" }, "金額（税抜き）"),
          h("th", {}, "税の扱い"),
          h("th", {}, "操作"),
        ),
      ),
      h(
        "tbody",
        {},
        entries.map((e) =>
          h(
            "tr",
            {},
            h("td", { "data-label": "書いた日" }, e.createdAt),
            h("td", { "data-label": "請求する月" }, monthLabel(e.month)),
            h("td", { "data-label": "相手" }, nameOf(e.clientId)),
            h("td", { "data-label": "内容" }, e.content),
            h("td", { "data-label": "金額（税抜き）", class: "amount" }, `${num(e.amount)} 円`),
            h("td", { "data-label": "税の扱い" }, e.taxable ? "税をかける" : "税をかけない"),
            actionCell(e, nameOf(e.clientId)),
          ),
        ),
      ),
    ),
  );
}

render();
