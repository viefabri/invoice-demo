import {
  BILLING_MONTHS,
  CLOSING_OPTIONS,
  DIFF_LABEL,
  NOW_MONTH,
  buildRun,
  closingLabel,
  commit,
  getState,
  isRunStale,
  monthLabel,
  num,
  recordRun,
  yen,
} from "./core.js";
import { $, diffBadge, fillSelect, h, renderShell, staleNotice } from "./ui.js";

renderShell("close");
const state = getState();

const monthSel = $("#month");
const closingSel = $("#closing");
fillSelect(monthSel, BILLING_MONTHS.map((m) => ({ value: m, label: monthLabel(m) })), state.run ? state.run.month : NOW_MONTH);
fillSelect(closingSel, CLOSING_OPTIONS, state.run ? state.run.closing : "end");

function resultRow(i) {
  return h(
    "tr",
    {},
    h("td", { "data-label": "取引先", class: "nw" }, i.name),
    h("td", { "data-label": "請求額（税込）", class: "amount" }, `${num(i.total)} 円`),
    h(
      "td",
      { "data-label": "先月との差", class: "nw" },
      h("div", {}, diffBadge(i.diff.kind, DIFF_LABEL[i.diff.kind]), i.diff.reason ? h("span", { class: "reason" }, i.diff.reason) : null),
    ),
    h(
      "td",
      { class: "act" },
      h("a", { class: "d-btn small ghost", href: `invoice.html?c=${encodeURIComponent(i.clientId)}`, "aria-label": `${i.name}の請求書を開く` }, "請求書を開く"),
    ),
  );
}

function renderResult(run, { previous, stale = false }) {
  const out = $("#result");
  if (run.items.length === 0) {
    out.replaceChildren(
      h("p", { class: "d-status warn" }, `${closingLabel(run.month, run.closing)}の締めで請求する取引先がありません。月や締め日を変えるか、取引先の一覧を確かめてください。`),
    );
    return;
  }
  // h() は null の子を読み飛ばす。replaceChildren に null を直接渡すと「null」という文字になるため、必ず h() で包む
  out.replaceChildren(
    h(
      "div",
      {},
      stale
        ? staleNotice({ withLink: false })
        : previous
          ? h("p", { class: "d-sub" }, "前回の処理の結果です。やり直すときはもう一度ボタンを押します。")
          : h("p", { class: "d-status", role: "status" }, "請求書と下書きを作りました。"),
      h(
        "p",
        { class: "d-summary" },
        h("span", {}, h("span", { class: "key" }, "締め日"), closingLabel(run.month, run.closing)),
        h("span", { id: "r-count" }, h("span", { class: "key" }, "件数"), `${run.items.length}件`),
        h("span", { id: "r-total" }, h("span", { class: "key" }, "合計"), h("span", { class: "total" }, yen(run.total))),
      ),
      // 次の一歩は、長い一覧の下ではなく、結果の要約のすぐ下に置く（スマホで見落とさないため）。古い結果のまま確認へは進ませない
      stale ? null : h("div", { class: "d-narrow", style: "margin-bottom:16px" }, h("a", { class: "d-btn block", id: "to-confirm", href: "confirm.html" }, "送る前の確認へ")),
      run.hasPrev ? null : h("p", { class: "d-sub" }, "先月の請求の記録がないので、すべて新規と表示します。"),
      run.notCollected > 0
        ? h("p", { class: "d-sub" }, `今月の請求の行のうち ${run.notCollected} 行は、別の締め日またはやめた取引先のため、今回は集めていません。`)
        : null,
      h(
        "table",
        { class: "d-table", id: "result-table" },
        h(
          "thead",
          {},
          h("tr", {}, h("th", {}, "取引先"), h("th", { class: "num" }, "請求額（税込）"), h("th", {}, "先月との差"), h("th", {}, "請求書")),
        ),
        h("tbody", {}, run.items.map(resultRow)),
      ),

    ),
  );
}

$("#form").addEventListener("submit", (ev) => {
  ev.preventDefault();
  const run = buildRun(state, monthSel.value, closingSel.value);
  // 取引先が1件もない処理は記録に残さない（前回の結果を消さないため）
  if (run.items.length > 0) {
    recordRun(state, run);
    commit();
  }
  renderResult(run, { previous: false });
  // 結果の先頭（作りましたの知らせ・要約・次へのボタン）が見える位置まで動かす。スマホでは入力欄が長く、結果が画面の下に隠れるため
  $("#result").scrollIntoView({ block: "start" });
});

if (state.run) renderResult(state.run, { previous: true, stale: isRunStale(state) });
