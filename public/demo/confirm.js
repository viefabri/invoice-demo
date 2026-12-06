import { DIFF_LABEL, closingLabel, commit, getState, isRunStale, num, yen } from "./core.js";
import { $, diffBadge, h, renderShell, staleNotice } from "./ui.js";

renderShell("confirm");
const state = getState();
const run = state.run;
const content = $("#content");
const dialog = $("#draft-dialog");

function openDraft(item) {
  const d = item.draft;
  $("#draft-meta").replaceChildren(
    h("dt", {}, "宛先"), h("dd", {}, d.to),
    h("dt", {}, "写し"), h("dd", {}, d.cc || "（なし）"),
    h("dt", {}, "件名"), h("dd", {}, d.subject),
    h("dt", {}, "添付"), h("dd", {}, item.attachment),
  );
  $("#draft-body").textContent = d.body;
  dialog.showModal();
}

$("#draft-close").addEventListener("click", () => dialog.close());

if (!run || run.items.length === 0) {
  content.replaceChildren(
    h("p", { class: "d-card" }, "まだ確認するものがありません。先に「締め日の処理」で請求書と下書きを作ります。"),
    h("div", { class: "d-row" }, h("a", { class: "d-btn", href: "close.html" }, "締め日の処理へ")),
  );
} else {
  render();
}

function render() {
  const total = run.items.length;
  // 処理のあとに一覧が変わっていたら、古い結果のまま送らせない
  const stale = isRunStale(state);
  const doneCount = () => run.items.filter((i) => run.checked[i.clientId]).length;
  const send = h("button", { type: "button", class: "d-btn", id: "send", disabled: true }, `${total}件を送信する`);
  const remain = h("p", { class: "d-sub", id: "remain", style: "margin:0" });
  const result = h("p", { class: "d-status warn", id: "send-result", role: "status", hidden: true });
  // 送信（の案内）のあとに、仕組みが止まったときの備えへの入口を出す
  const help = h("p", { id: "send-help", class: "d-sub", hidden: true }, h("a", { href: "help.html" }, "仕組みが止まったときの備えを見る"));

  function refresh() {
    const left = total - doneCount();
    send.disabled = stale || left > 0;
    if (stale) remain.textContent = "締め日の処理をやり直すまで、送信できません。";
    else remain.textContent = left > 0 ? `あと ${left} 件に印が付くと、送信できます。` : "全部に印が付きました。";
  }

  const rows = run.items.map((i) => {
    const box = h("input", {
      type: "checkbox",
      class: "d-check",
      "aria-label": `${i.name}を確認した`,
      checked: run.checked[i.clientId] ? true : null,
      onchange: (ev) => {
        run.checked[i.clientId] = ev.target.checked;
        commit();
        result.hidden = true;
        help.hidden = true;
        refresh();
      },
    });
    return h(
      "tr",
      {},
      h("td", { "data-label": "確認" }, box),
      // 取引先の名前と宛先を1つの欄に重ねる（宛先は小さい灰色の1行＝行の高さを抑えて請求額と差を目立たせる）
      h(
        "td",
        { "data-label": "取引先・宛先" },
        h("div", {}, h("span", { class: "client" }, i.name), h("span", { class: "mail" }, i.email)),
      ),
      // 添付はファイル名でなく PDF の印で示す（ファイル名は印に重ねたときと、下書きの窓で見られる）
      h(
        "td",
        { "data-label": "添付（請求書）" },
        h("span", { class: "pdf", title: i.attachment, "aria-label": `請求書の PDF（${i.attachment}）`, role: "img" }, "PDF"),
      ),
      h("td", { "data-label": "請求額", class: "amount" }, `${num(i.total)} 円`),
      h(
        "td",
        { "data-label": "先月との差", class: "nw" },
        h("div", {}, diffBadge(i.diff.kind, DIFF_LABEL[i.diff.kind]), i.diff.reason ? h("span", { class: "reason" }, i.diff.reason) : null),
      ),
      h(
        "td",
        { class: "act" },
        h(
          "div",
          { class: "btns" },
          h("a", { class: "d-btn small ghost", href: `invoice.html?c=${encodeURIComponent(i.clientId)}`, "aria-label": `${i.name}の請求書を開く` }, "請求書"),
          h("button", { type: "button", class: "d-btn small ghost", "aria-label": `${i.name}のメールの下書きを見る`, onclick: () => openDraft(i) }, "下書き"),
        ),
      ),
    );
  });

  send.addEventListener("click", () => {
    // 見本なので送らない。外へ出る通信も、メールソフトの起動もしない
    result.textContent = "見本なので送信しません。実際に作るときは、ここで人が送ります。";
    result.hidden = false;
    help.hidden = false;
    // 案内とリンクが画面の外に出ないよう、出した直後に見える位置まで送る
    help.scrollIntoView({ block: "nearest" });
  });

  content.replaceChildren(
    // replaceChildren に null を渡すと「null」という文字になるため、空の配列を広げる
    ...(stale ? [staleNotice()] : []),
    h(
      "p",
      { class: "d-summary", id: "summary" },
      h("span", {}, h("span", { class: "key" }, "締め日"), closingLabel(run.month, run.closing)),
      h("span", {}, h("span", { class: "key" }, "件数"), `${total}件`),
      h("span", {}, h("span", { class: "key" }, "合計"), h("span", { class: "total" }, yen(run.total))),
    ),
    h(
      "table",
      { class: "d-table", id: "confirm-table" },
      h(
        "thead",
        {},
        h(
          "tr",
          {},
          h("th", {}, "確認"),
          h("th", {}, "取引先・宛先"),
          h("th", {}, "添付（請求書）"),
          h("th", { class: "num" }, "請求額"),
          h("th", {}, "先月との差"),
          h("th", {}, "見る"),
        ),
      ),
      h("tbody", {}, rows),
    ),
    h(
      "div",
      { class: "d-row", style: "justify-content:space-between" },
      h("div", {}, h("p", { style: "margin:0 0 4px" }, "送信は人が押します。宛先・添付・金額を確かめたら、確認に印を付けてから送信します。"), remain),
      send,
    ),
    result,
    help,
  );
  refresh();
}
