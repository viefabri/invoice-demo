// 画面の共通部品: 要素の組み立て・ヘッダー・ナビ・メッセージ
// 利用者が入れた文字は必ず文字として入れる（HTML として解釈される書き方は使わない）。

import { OFFICE_NAME, getState, isPersistent } from "./core.js";

// role は持ち場の札（人／仕組み）。要件の「人がやるのは入力と送る前の確認だけ」を画面でも見せる
// 2つの一覧は手順2（入力）の続きなので札を付けない（札の数を「人の持ち場は2か所」とそろえる）
const NAV = [
  { key: "index", href: "./", label: "はじめに" },
  { key: "input", href: "input.html", label: "入力", role: "人" },
  { key: "entries", href: "entries.html", label: "今月の請求の一覧" },
  { key: "clients", href: "clients.html", label: "取引先の一覧" },
  { key: "close", href: "close.html", label: "締め日の処理", role: "仕組み" },
  { key: "confirm", href: "confirm.html", label: "送る前の確認", role: "人" },
  { key: "export", href: "export.html", label: "ダウンロード" },
  { key: "help", href: "help.html", label: "止まったときは" },
];

/** 要素を作る小さな関数。children は文字列・要素・配列（null は無視） */
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === "class") el.className = v;
    else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? "" : v);
  }
  append(el, children);
  return el;
}

function append(el, children) {
  for (const c of children.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

export function $(selector, root = document) {
  const el = root.querySelector(selector);
  if (!el) throw new Error(`要素が見つかりません: ${selector}`);
  return el;
}

/** セレクトの選択肢を入れ直す */
export function fillSelect(select, options, selected) {
  select.replaceChildren(
    ...options.map((o) =>
      h("option", { value: o.value, selected: o.value === selected ? true : null }, o.label),
    ),
  );
}

/** 差の印（文字と記号つき。色だけに頼らない） */
export function diffBadge(kind, label) {
  return h("span", { class: `badge ${kind}` }, label);
}

/** 画面の共通の枠（見本の帯・ヘッダー・ナビ）を付ける。current は NAV の key */
export function renderShell(current) {
  // 保存が使えるかは getState の中で判明するので、先に呼ぶ
  getState();
  document.body.classList.add("d-body");
  const main = $("#main");
  const nav = h(
    "nav",
    { class: "d-nav", "aria-label": "画面の行き来" },
    h(
      "ul",
      {},
      NAV.map((n) =>
        h(
          "li",
          {},
          h(
            "a",
            { href: n.href, "aria-current": n.key === current ? "page" : null, "aria-label": n.role ? `${n.label}（${n.role === "人" ? "人が行う" : "仕組みが行う"}）` : null },
            n.label,
            n.role ? [" ", h("span", { class: "d-tag", "aria-hidden": "true" }, n.role)] : null,
          ),
        ),
      ),
    ),
  );
  document.body.prepend(
    h("a", { class: "d-skip", href: "#main" }, "本文へ移る"),
    h(
      "header",
      { class: "header d-header" },
      h("span", { class: "office" }, OFFICE_NAME),
      h("span", { class: "sample-note" }, "見本の画面（架空のデータ）"),
    ),
    nav,
  );
  if (!isPersistent()) {
    main.prepend(
      h(
        "p",
        { class: "d-status warn", role: "status", id: "storage-warning" },
        "このブラウザでは保存できません。入れた内容は、ページを移ると消えます。画面の動きは試せます。",
      ),
    );
  }
  showCurrentTab(nav.querySelector("ul"));
}

/**
 * スマホ幅で横に隠れた「今いる画面」のタブを、ナビの真ん中へ寄せて見えるようにする。
 * 画面全体は動かさず、ナビの中だけを動かす。フォント読み込みで幅が変わるので、読み込み後にもう一度寄せる。
 */
function showCurrentTab(ul) {
  const here = ul.querySelector('[aria-current="page"]');
  if (!here) return;
  const place = () => {
    const left = here.getBoundingClientRect().left - ul.getBoundingClientRect().left + ul.scrollLeft;
    ul.scrollLeft = Math.max(0, left - (ul.clientWidth - here.offsetWidth) / 2);
  };
  place();
  document.fonts?.ready.then(place);
  window.addEventListener("load", place, { once: true });
}

/** 成功・注意のメッセージ枠に文を入れて見せる（role=status で読み上げられる） */
export function showStatus(el, text, { warn = false } = {}) {
  el.textContent = text;
  el.hidden = false;
  el.classList.toggle("warn", warn);
}

/**
 * 処理のあとに一覧が変わって、保存してある結果が古いときの知らせ。
 * 古い結果のまま送らせないため、確認・請求書・締め日の処理の各画面に出す
 */
export function staleNotice({ withLink = true } = {}) {
  return h(
    "p",
    { class: "d-status warn", id: "stale-notice", role: "status" },
    "処理のあとに一覧が変わりました。締め日の処理をやり直してください。",
    withLink ? [" ", h("a", { href: "close.html" }, "締め日の処理へ")] : null,
  );
}
