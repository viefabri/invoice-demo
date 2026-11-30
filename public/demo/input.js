import {
  BILLING_MONTHS,
  NOW_MONTH,
  commit,
  getState,
  isActive,
  monthLabel,
  nextId,
  parseAmount,
  todayStr,
  taxLabel,
  yen,
} from "./core.js";
import { $, fillSelect, renderShell, showStatus } from "./ui.js";

renderShell("input");
const state = getState();

const clientSel = $("#client");
const contentEl = $("#content");
const amountEl = $("#amount");
const monthSel = $("#month");

fillSelect(
  clientSel,
  [{ value: "", label: "選んでください" }, ...state.clients.map((c) => ({ value: c.id, label: c.name }))],
  "",
);
fillSelect(
  monthSel,
  BILLING_MONTHS.map((m) => ({ value: m, label: monthLabel(m) })),
  NOW_MONTH,
);

/** 欄の下に直し方を出す。空文字なら消す */
function setError(id, el, message) {
  $(`#err-${id}`).textContent = message;
  if (message) el.setAttribute("aria-invalid", "true");
  else el.removeAttribute("aria-invalid");
}

function validate() {
  const errors = [];
  const client = state.clients.find((c) => c.id === clientSel.value);
  if (!client) {
    errors.push(["client", clientSel, "相手を選んでください。"]);
  } else if (!isActive(client, monthSel.value)) {
    const range = client.end
      ? `${monthLabel(client.start)}から${monthLabel(client.end)}まで`
      : `${monthLabel(client.start)}から`;
    errors.push(["client", clientSel, `この取引先の請求は${range}です。請求する月か相手を直してください。`]);
  }
  const content = contentEl.value.trim();
  if (!content) errors.push(["content", contentEl, "内容を入れてください。例: 打ち合わせ資料の作成（追加分）"]);
  const amount = parseAmount(amountEl.value);
  if (!amount.ok) errors.push(["amount", amountEl, amount.error]);
  return { errors, client, content, amount };
}

$("#form").addEventListener("submit", (ev) => {
  ev.preventDefault();
  const { errors, client, content, amount } = validate();
  for (const [id, el] of [["client", clientSel], ["content", contentEl], ["amount", amountEl]]) {
    const hit = errors.find((e) => e[0] === id);
    setError(id, el, hit ? hit[2] : "");
  }
  const done = $("#done");
  if (errors.length > 0) {
    done.hidden = true;
    $("#next").hidden = true;
    errors[0][1].focus();
    return;
  }
  const tax = document.querySelector('input[name="tax"]:checked').value;
  state.entries.push({
    id: nextId("e"),
    clientId: client.id,
    content,
    amount: amount.value,
    month: monthSel.value,
    tax,
    createdAt: todayStr(),
  });
  commit();
  showStatus(
    done,
    `記録しました: ${client.name}・${content}・${yen(amount.value)}（税抜・消費税 ${taxLabel(tax)}）`,
  );
  // 消費税は「ふだんは 10%」。選び直した分が次の行に残らないよう、10% に戻してたたむ
  document.querySelector('input[name="tax"][value="10"]').checked = true;
  $("#tax-more").open = false;
  $("#next").hidden = false;
  contentEl.value = "";
  amountEl.value = "";
  contentEl.focus();
});
