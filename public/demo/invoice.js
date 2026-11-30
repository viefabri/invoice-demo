import {
  OFFICE_NAME,
  REGISTRATION_NO,
  TAX_RATE_PERCENT,
  closingDate,
  dateLabel,
  getState,
  isRunStale,
  monthLabel,
  num,
} from "./core.js";
import { $, h, renderShell, staleNotice } from "./ui.js";

renderShell("confirm");
const run = getState().run;
const id = new URLSearchParams(location.search).get("c");
const index = run ? run.items.findIndex((i) => i.clientId === id) : -1;
const content = $("#content");

if (index < 0) {
  content.replaceChildren(
    h("h1", {}, "請求書"),
    h("p", { class: "d-card" }, "この請求書はまだ作られていません。先に「締め日の処理」で請求書と下書きを作ります。"),
    h("div", { class: "d-row" }, h("a", { class: "d-btn", href: "close.html" }, "締め日の処理へ")),
  );
} else {
  const item = run.items[index];
  const yen = (n) => `${num(n)} 円`;
  const number = `${run.month.replace("-", "")}-${String(index + 1).padStart(2, "0")}`;
  const pct = `${TAX_RATE_PERCENT}%`;
  document.title = `請求書 ${number}（見本）｜請求書づくりの見本（架空のデータ）`;

  // 税の対象の分と対象外の分（立替の実費など）を分けて見せる。小計に混ぜない
  const totalRows = [
    [`${pct}対象（税抜き）`, yen(item.taxableSum)],
    item.nonTaxableSum !== 0 ? ["税の対象外の小計", yen(item.nonTaxableSum)] : null,
    [`消費税（${pct}）`, yen(item.tax)],
  ].filter(Boolean);

  content.replaceChildren(
    // replaceChildren に null を渡すと「null」という文字になるため、空の配列を広げる
    ...(isRunStale(getState()) ? [staleNotice()] : []),
    h(
      "div",
      { class: "d-sheet" },
      h("p", { class: "d-band" }, "見本（架空のデータ）です。実際の請求書ではありません。"),
      h(
        "div",
        { class: "d-sheet-body" },
        h("h1", {}, "請求書"),
        h(
          "div",
          { class: "d-sheet-head" },
          h("div", {}, h("p", { class: "to" }, `${item.name}`), h("p", {}, item.addressee)),
          h(
            "div",
            {},
            h("p", {}, `請求書番号: ${number}`),
            h("p", {}, `発行日: ${dateLabel(closingDate(run.month, run.closing))}`),
            h("p", {}, `対象: ${monthLabel(run.month)}分`),
          ),
          h("div", {}, h("p", {}, h("strong", {}, OFFICE_NAME)), h("p", {}, `登録番号: ${REGISTRATION_NO}`)),
        ),
        h(
          "table",
          {},
          h("thead", {}, h("tr", {}, h("th", {}, "内容"), h("th", { class: "num" }, "金額（税抜き）"), h("th", {}, "税"))),
          h(
            "tbody",
            {},
            item.lines.map((l) =>
              h("tr", {}, h("td", {}, l.content), h("td", { class: "amount" }, yen(l.amount)), h("td", {}, l.taxable ? pct : "対象外")),
            ),
          ),
        ),
        h(
          "table",
          { class: "totals" },
          h(
            "tbody",
            {},
            totalRows.map(([k, v]) => h("tr", {}, h("td", {}, k), h("td", { class: "amount" }, v))),
            h("tr", { class: "grand" }, h("td", {}, "ご請求額（税込）"), h("td", { class: "amount", id: "invoice-total" }, yen(item.total))),
          ),
        ),
      ),
    ),
    h(
      "div",
      { class: "d-row d-noprint" },
      h("button", { type: "button", class: "d-btn", onclick: () => window.print() }, "印刷する（PDF にもできます）"),
      h("a", { class: "d-btn ghost", href: "confirm.html" }, "送る前の確認へ戻る"),
    ),
  );
}
