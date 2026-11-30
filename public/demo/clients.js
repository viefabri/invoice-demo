import {
  CLIENT_MONTHS,
  CLOSING_OPTIONS,
  DEFAULT_TAX,
  ROUNDING_OPTIONS,
  TAX_OPTIONS,
  commit,
  getState,
  isEmail,
  monthLabel,
  nextId,
  num,
  optionLabel,
  parseAmount,
  taxLabel,
} from "./core.js";
import { $, fillSelect, h, renderShell, showStatus } from "./ui.js";

renderShell("clients");
const state = getState();
// 直している取引先の id。null のときは足す
let editingId = null;

const FIELDS = ["name", "addressee", "email", "cc", "monthly", "monthlyNote"];
const el = Object.fromEntries([...FIELDS, "monthlyTax", "closing", "rounding", "start", "end"].map((k) => [k, $(`#${k}`)]));

fillSelect(el.monthlyTax, TAX_OPTIONS, DEFAULT_TAX);
fillSelect(el.closing, CLOSING_OPTIONS, "end");
fillSelect(el.rounding, ROUNDING_OPTIONS, "floor");
fillSelect(el.start, CLIENT_MONTHS.map((m) => ({ value: m, label: monthLabel(m) })), "2026-12");
fillSelect(el.end, [{ value: "", label: "（続いている）" }, ...CLIENT_MONTHS.map((m) => ({ value: m, label: monthLabel(m) }))], "");

function periodText(c) {
  return `${monthLabel(c.start)}〜${c.end ? monthLabel(c.end) : ""}`;
}

function renderList() {
  $("#count").textContent = `${state.clients.length}件`;
  $("#list").replaceChildren(
    h(
      "table",
      { class: "d-table" },
      h(
        "thead",
        {},
        h(
          "tr",
          {},
          ["取引先", "宛名", "送り先（写し）", "毎月の金額（内容）", "締め日", "端数の決まり", "期間", "操作"].map((t) =>
            h("th", { class: t === "毎月の金額（内容）" ? "num" : null }, t),
          ),
        ),
      ),
      h(
        "tbody",
        {},
        state.clients.map((c) =>
          h(
            "tr",
            {},
            h("td", { "data-label": "取引先" }, c.name),
            h("td", { "data-label": "宛名" }, c.addressee),
            h("td", { "data-label": "送り先（写し）" }, h("div", {}, c.email, c.cc ? h("span", { class: "reason" }, `写し: ${c.cc}`) : null)),
            h("td", { "data-label": "毎月の金額", class: "amount" }, h("div", {}, c.monthly > 0 ? `${num(c.monthly)} 円` : "なし", c.monthly > 0 ? h("span", { class: "reason" }, `${c.monthlyNote}（消費税 ${taxLabel(c.monthlyTax)}）`) : null)),
            h("td", { "data-label": "締め日" }, optionLabel(CLOSING_OPTIONS, c.closing)),
            h("td", { "data-label": "端数の決まり" }, optionLabel(ROUNDING_OPTIONS, c.rounding)),
            h("td", { "data-label": "期間" }, periodText(c)),
            h(
              "td",
              { class: "act" },
              h("button", { type: "button", class: "d-btn small ghost", "aria-label": `${c.name}を修正`, onclick: () => startEdit(c) }, "修正"),
            ),
          ),
        ),
      ),
    ),
  );
}

function setError(id, message) {
  $(`#err-${id}`).textContent = message;
  if (message) el[id].setAttribute("aria-invalid", "true");
  else el[id].removeAttribute("aria-invalid");
}

function clearErrors() {
  for (const k of [...FIELDS, "end"]) setError(k, "");
}

function startEdit(c) {
  editingId = c.id;
  for (const k of FIELDS) el[k].value = k === "monthly" ? String(c.monthly) : c[k];
  for (const k of ["monthlyTax", "closing", "rounding", "start", "end"]) el[k].value = c[k];
  $("#form-title").textContent = "取引先を修正";
  $("#submit").textContent = "修正した内容を保存する";
  $("#cancel").hidden = false;
  $("#done").hidden = true;
  clearErrors();
  el.name.focus();
  el.name.scrollIntoView({ block: "center" });
}

function resetForm() {
  editingId = null;
  for (const k of FIELDS) el[k].value = "";
  el.monthlyTax.value = DEFAULT_TAX;
  el.closing.value = "end";
  el.rounding.value = "floor";
  el.start.value = "2026-12";
  el.end.value = "";
  $("#form-title").textContent = "取引先を足す";
  $("#submit").textContent = "取引先を足す";
  $("#cancel").hidden = true;
  clearErrors();
}

$("#cancel").addEventListener("click", resetForm);

function validate() {
  const errors = {};
  const name = el.name.value.trim();
  if (!name) errors.name = "取引先の名前を入れてください。例: 株式会社見本商事";
  const addressee = el.addressee.value.trim();
  if (!addressee) errors.addressee = "宛名を入れてください。例: 経理ご担当者様";
  const email = el.email.value.trim();
  if (!email) errors.email = "送り先のメールを入れてください。例: keiri@example.com";
  else if (!isEmail(email)) errors.email = "メールアドレスの形になっていません。例: keiri@example.com";
  const cc = el.cc.value.trim();
  if (cc && !isEmail(cc)) errors.cc = "メールアドレスの形になっていません。写しがなければ空のままにします。";
  const monthly = parseAmount(el.monthly.value || "0", { allowNegative: false, allowZero: true });
  if (!monthly.ok) errors.monthly = monthly.error;
  const monthlyNote = el.monthlyNote.value.trim();
  if (monthly.ok && monthly.value > 0 && !monthlyNote) errors.monthlyNote = "毎月の金額の内容を入れてください。例: 毎月の定額分";
  if (el.end.value && el.end.value < el.start.value) errors.end = "やめた月は、始めた月と同じか、あとの月にしてください。";
  return {
    errors,
    value: {
      name,
      addressee,
      email,
      cc,
      monthly: monthly.ok ? monthly.value : 0,
      monthlyNote,
      monthlyTax: el.monthlyTax.value,
      closing: el.closing.value,
      rounding: el.rounding.value,
      start: el.start.value,
      end: el.end.value,
    },
  };
}

$("#form").addEventListener("submit", (ev) => {
  ev.preventDefault();
  const { errors, value } = validate();
  for (const k of [...FIELDS, "end"]) setError(k, errors[k] || "");
  const first = [...FIELDS, "end"].find((k) => errors[k]);
  if (first) {
    $("#done").hidden = true;
    el[first].focus();
    return;
  }
  const adding = editingId === null;
  if (adding) {
    state.clients.push({ id: nextId("c"), ...value });
  } else {
    Object.assign(state.clients.find((c) => c.id === editingId), value);
  }
  commit();
  renderList();
  resetForm();
  showStatus($("#done"), adding ? `取引先を足しました: ${value.name}` : `修正しました: ${value.name}`);
});

renderList();
