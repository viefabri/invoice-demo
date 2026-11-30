// 請求書づくりの見本（動くデモ）: データ・保存・計算・CSV の部品
// 画面の部品（DOM）には触れない。計算はすべて整数（円）で行い、小数を持ち込まない。

export const OFFICE_NAME = "サンプル事務所";
export const REGISTRATION_NO = "T0000000000000";
// 見本の設定。税率は 10%・8%（軽減税率）から行ごとに選ぶ（実際に作るときは事務所の決まりに合わせて設定する）
// 見本の「今月」。実際の日付に左右されず、いつ見ても同じ結果にするため固定する
export const NOW_MONTH = "2026-12";

// 保存キーに版を付ける。形を変えたときは版を上げ、古い保存は読まずに初期データへ戻す
const STORAGE_KEY = "invoice-demo:data:v2";
// 保存の形（clients・entries・history・run の項目）を変えたら必ず上げる。上げ忘れると前の保存が isValidState で黙って捨てられる
const DATA_VERSION = 2;

export const BILLING_MONTHS = ["2026-12", "2027-01", "2027-02", "2027-03"];
export const CLIENT_MONTHS = monthRange("2026-06", "2027-12");

export const CLOSING_OPTIONS = [
  { value: "end", label: "末日" },
  { value: "5", label: "5日" },
  { value: "10", label: "10日" },
  { value: "15", label: "15日" },
  { value: "20", label: "20日" },
  { value: "25", label: "25日" },
];

export const ROUNDING_OPTIONS = [
  { value: "floor", label: "切り捨て" },
  { value: "round", label: "四捨五入" },
  { value: "ceil", label: "切り上げ" },
];

// 消費税の欄の選択肢。value の "10"・"8" は税率（%）、"none" は対象外（消費税のかからない分）
export const TAX_OPTIONS = [
  { value: "10", label: "10%" },
  { value: "8", label: "8%（軽減税率）" },
  { value: "none", label: "対象外" },
];
export const DEFAULT_TAX = "10";
// 請求書に出す順番。税率ごとの合計はこの順に並べる
const TAX_RATES = ["10", "8"];

export function taxLabel(value) {
  const hit = TAX_OPTIONS.find((o) => o.value === value);
  return hit ? hit.label : String(value);
}

/** ダウンロードの CSV に書く短い形（10%・8%・対象外）。取り込みでも同じ形を読める */
export function taxCsvLabel(value) {
  return value === "none" ? "対象外" : `${value}%`;
}

/**
 * 消費税の入力（10%・8%・対象外）を value にそろえる。表計算で起きる書き方の揺れ
 * （10・0.1・10％・8%軽減・軽減税率 など）を受け付け、それ以外は直し方つきの誤りにする。
 * 戻り値は { ok: true, value } か { ok: false, error }
 */
export function parseTax(raw) {
  const fail = { ok: false, error: "消費税は「10%」「8%」「対象外」のどれかで入れてください。" };
  // 全角を半角へ、空白を除く。セルの 10% は数として 0.1 で来ることもある
  let s = String(raw ?? "").normalize("NFKC").replace(/\s+/g, "");
  if (s === "") return { ok: true, value: DEFAULT_TAX, defaulted: true };
  if (s === "対象外") return { ok: true, value: "none" };
  const light = /軽減/.test(s);
  s = s.replace(/[()]/g, "").replace(/軽減税率|軽減/, "");
  if (/^(10%?|0\.1|0\.10)$/.test(s) && !light) return { ok: true, value: "10" };
  if (/^(8%?|0\.08)$/.test(s) || (light && s === "")) return { ok: true, value: "8" };
  return fail;
}

export const DIFF_LABEL = {
  up: "▲ 増",
  down: "▼ 減",
  new: "＋ 新規",
  same: "＝ 変わらず",
};

// 金額の絶対値の上限。桁あふれと見間違いを防ぐ
const AMOUNT_LIMIT = 100000000;

/* ===== 月・日付・金額の整形 ===== */

export function monthRange(from, to) {
  const out = [];
  let [y, m] = from.split("-").map(Number);
  for (;;) {
    const s = `${y}-${String(m).padStart(2, "0")}`;
    out.push(s);
    if (s === to) return out;
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
}

export function monthLabel(ym) {
  const [y, m] = ym.split("-").map(Number);
  return `${y}年${m}月`;
}

export function prevMonth(ym) {
  const [y, m] = ym.split("-").map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
}

/** 端末の暦の日付（YYYY-MM-DD）。書いた日の表示に使う */
export function todayStr() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** 締め日の暦の日付。「末日」はその月の最終日 */
export function closingDate(month, closing) {
  const [y, m] = month.split("-").map(Number);
  const d = closing === "end" ? new Date(y, m, 0).getDate() : Number(closing);
  return { y, m, d };
}

export function dateLabel({ y, m, d }) {
  return `${y}年${m}月${d}日`;
}

export function closingLabel(month, closing) {
  const { y, m, d } = closingDate(month, closing);
  return closing === "end" ? `${y}年${m}月末` : `${y}年${m}月${d}日`;
}

/** 3桁区切りの数字。負の数は全角ではなく「−」（U+2212）で見やすくする */
export function num(n) {
  const s = Math.abs(n).toLocaleString("ja-JP");
  return n < 0 ? `−${s}` : s;
}

export function yen(n) {
  return `${num(n)} 円`;
}

export function optionLabel(options, value) {
  const hit = options.find((o) => o.value === value);
  return hit ? hit.label : value;
}

/* ===== 入力の読み取り（境界でだけ検証する） ===== */

/**
 * 金額の入力を整数にする。全角数字・カンマ・「円」「¥」・各種マイナス記号を受け付ける。
 * 戻り値は { ok: true, value } か { ok: false, error }（error は直し方つきの文）
 */
export function parseAmount(raw, { allowNegative = true, allowZero = false } = {}) {
  // 全角の数字や記号を半角へ。スマホの変換候補で全角になりやすいため
  let s = String(raw ?? "").normalize("NFKC");
  s = s.replace(/[−‐-―ー]/g, "-").replace(/[,\s円¥￥]/g, "");
  if (s === "") {
    return { ok: false, error: "金額を入れてください。例: 15,000" };
  }
  if (!/^-?\d+$/.test(s)) {
    return {
      ok: false,
      error: allowNegative
        ? "金額は数字だけで入れてください。例: 15,000（値引きは -10,000）"
        : "金額は数字だけで入れてください。例: 50,000",
    };
  }
  const value = Number(s);
  if (value < 0 && !allowNegative) {
    return { ok: false, error: "金額は 0 以上で入れてください。" };
  }
  if (value === 0 && !allowZero) {
    return { ok: false, error: "0 円は記録できません。金額を入れ直してください。" };
  }
  if (Math.abs(value) >= AMOUNT_LIMIT) {
    return { ok: false, error: "金額が大きすぎます。1億円未満で入れてください。" };
  }
  return { ok: true, value };
}

export function isEmail(s) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
}

/* ===== 保存（localStorage が使えなくても動かす） ===== */

let state = null;
let persistent = true;

/** 保存できているか。使えないブラウザでは画面に注意書きを出すために参照する */
export function isPersistent() {
  return persistent;
}

function seedData() {
  const today = todayStr();
  const mk = (id, name, addressee, email, cc, monthly, closing, rounding, start) => ({
    id,
    name,
    addressee,
    email,
    cc,
    monthly,
    monthlyTax: DEFAULT_TAX,
    monthlyNote: "毎月の定額分",
    closing,
    rounding,
    start,
    end: "",
  });
  const clients = [
    mk("c1", "株式会社見本商事", "経理ご担当者様", "keiri@mihon-shoji.example.jp", "partner@mihon-shoji.example.jp", 50000, "end", "floor", "2026-06"),
    mk("c2", "例題企画株式会社", "ご担当者様", "info@reidai-kikaku.example.jp", "", 30000, "end", "floor", "2026-06"),
    mk("c3", "有限会社みほん堂", "ご担当者様", "office@mihondo.example.com", "", 20000, "end", "round", "2026-06"),
    mk("c4", "合同会社サンプルワークス", "経理ご担当者様", "billing@sample-works.example.com", "", 50000, "end", "floor", "2026-06"),
    mk("c5", "株式会社テスト物産", "経理ご担当者様", "keiri@test-bussan.example.jp", "", 100000, "end", "floor", "2026-06"),
    mk("c6", "サンプル商店", "店長様", "tencho@sample-shoten.example.jp", "", 25000, "end", "ceil", "2026-12"),
    mk("c7", "株式会社例示サービス", "総務ご担当者様", "soumu@reiji-service.example.com", "", 40000, "end", "floor", "2026-06"),
  ];
  const entries = [
    { id: "e1", clientId: "c4", content: "立替の実費", amount: 4950, month: NOW_MONTH, tax: "none", createdAt: today },
    { id: "e2", clientId: "c5", content: "今月だけの値引き", amount: -10000, month: NOW_MONTH, tax: "10", createdAt: today },
  ];
  // 11月の請求の記録（先月との差の比べ先）。サンプル商店は12月から始めるので無い
  const history = [
    ["c1", 50000], ["c2", 30000], ["c3", 20000], ["c4", 50000], ["c5", 100000], ["c7", 40000],
  ].map(([clientId, subtotal]) => ({
    month: "2026-11",
    clientId,
    subtotal,
    tax: subtotal / 10,
    total: subtotal + subtotal / 10,
    diff: "",
  }));
  return { v: DATA_VERSION, seq: 100, clients, entries, history, run: null };
}

const isStr = (v) => typeof v === "string";
const isInt = (v) => Number.isInteger(v);
const isMonth = (v) => isStr(v) && /^\d{4}-\d{2}$/.test(v);
const isTax = (v) => TAX_OPTIONS.some((o) => o.value === v);
const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

function isValidClient(c) {
  return (
    isObj(c) &&
    [c.id, c.name, c.addressee, c.email, c.cc, c.monthlyNote].every(isStr) &&
    isInt(c.monthly) && c.monthly >= 0 && isTax(c.monthlyTax) &&
    CLOSING_OPTIONS.some((o) => o.value === c.closing) &&
    ROUNDING_OPTIONS.some((o) => o.value === c.rounding) &&
    isMonth(c.start) && (c.end === "" || isMonth(c.end))
  );
}

function isValidEntry(e) {
  return (
    isObj(e) &&
    [e.id, e.clientId, e.content, e.createdAt].every(isStr) &&
    isInt(e.amount) && isMonth(e.month) && isTax(e.tax)
  );
}

function isValidHistory(h) {
  return (
    isObj(h) &&
    isStr(h.clientId) && isMonth(h.month) && isStr(h.diff) &&
    [h.subtotal, h.tax, h.total].every(isInt)
  );
}

function isValidRunItem(i) {
  return (
    isObj(i) &&
    [i.clientId, i.name, i.addressee, i.email, i.cc, i.attachment].every(isStr) &&
    Array.isArray(i.lines) &&
    i.lines.every((l) => isObj(l) && isStr(l.kind) && isStr(l.content) && isInt(l.amount) && isTax(l.tax)) &&
    Array.isArray(i.groups) && i.groups.every((g) => isObj(g) && TAX_RATES.includes(g.rate) && isInt(g.base) && isInt(g.tax)) &&
    [i.exemptSum, i.subtotal, i.tax, i.total].every(isInt) &&
    (i.prev === null || isInt(i.prev)) &&
    isObj(i.diff) && Object.hasOwn(DIFF_LABEL, i.diff.kind) && isStr(i.diff.reason) &&
    isObj(i.draft) && [i.draft.to, i.draft.cc, i.draft.subject, i.draft.body].every(isStr)
  );
}

function isValidRun(r) {
  return (
    r === null ||
    (isObj(r) &&
      isMonth(r.month) && isStr(r.closing) && isStr(r.createdAt) &&
      isInt(r.total) && isInt(r.notCollected) && typeof r.hasPrev === "boolean" &&
      isObj(r.checked) &&
      Array.isArray(r.items) && r.items.every(isValidRunItem))
  );
}

/**
 * 保存の中身が使える形かを、型まで含めて確かめる。壊れた保存や手で書き換えた保存を
 * 読み込んで画面が止まらないよう、合わないものは丸ごと捨てて初期データに戻す
 */
function isValidState(s) {
  return (
    isObj(s) &&
    s.v === DATA_VERSION &&
    isInt(s.seq) &&
    Array.isArray(s.clients) && s.clients.every(isValidClient) &&
    Array.isArray(s.entries) && s.entries.every(isValidEntry) &&
    Array.isArray(s.history) && s.history.every(isValidHistory) &&
    isValidRun(s.run ?? null)
  );
}

/** 現在のデータ。初回と壊れた保存のときは架空の初期データを入れる */
export function getState() {
  if (state) return state;
  let raw = null;
  try {
    raw = window.localStorage.getItem(STORAGE_KEY);
  } catch {
    // 保存が使えない（プライベートモードや設定で無効）。画面は動かし続ける
    persistent = false;
  }
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (isValidState(parsed)) state = parsed;
    } catch {
      // 壊れた保存は読まずに捨てて、初期データから始める
    }
  }
  if (!state) {
    state = seedData();
    commit();
  }
  return state;
}

/** 変更を保存する。保存に失敗しても画面は止めず、注意書きの対象にする */
export function commit() {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    persistent = false;
  }
}

/** 最初の状態に戻す */
export function resetState() {
  state = seedData();
  commit();
  return state;
}

export function nextId(prefix) {
  const s = getState();
  s.seq += 1;
  return `${prefix}${s.seq}`;
}

/* ===== 計算 ===== */

/**
 * 消費税額。税抜の合計 × 税率 を、取引先ごとの決まりで円にする。
 * 呼び出し側は税率ごとに税抜の額を合計してから、税率ごとに1回だけ呼ぶ（行ごとに丸めて足さない）。
 * 端数処理は絶対値に対して行い、符号は戻す（値引きで合計が負でも同じ決まりで丸める）。
 * 整数だけで計算する（税率を掛けた値を 100 で割る）。
 */
export function taxOf(base, rounding, ratePercent = 10) {
  const n = Math.abs(base) * ratePercent;
  let q;
  if (rounding === "ceil") q = Math.floor((n + 99) / 100);
  else if (rounding === "round") q = Math.floor((n + 50) / 100);
  else q = Math.floor(n / 100);
  return base < 0 ? -q : q;
}

/**
 * 1通の請求書の消費税を計算する。税率ごとに税抜の額を合計し、税率ごとに1回だけ端数処理する。
 * 戻り値: groups（使った税率の分だけ。10%→8% の順）・exemptSum（対象外の合計）・subtotal・tax・total
 */
export function computeTax(lines, rounding) {
  const groups = [];
  for (const rate of TAX_RATES) {
    const own = lines.filter((l) => l.tax === rate);
    if (own.length === 0) continue;
    const base = own.reduce((a, l) => a + l.amount, 0);
    groups.push({ rate, base, tax: taxOf(base, rounding, Number(rate)) });
  }
  const exemptSum = lines.filter((l) => l.tax === "none").reduce((a, l) => a + l.amount, 0);
  const subtotal = groups.reduce((a, g) => a + g.base, 0) + exemptSum;
  const tax = groups.reduce((a, g) => a + g.tax, 0);
  return { groups, exemptSum, subtotal, tax, total: subtotal + tax };
}

/** 取引先がその月に請求の対象か。やめた月を過ぎた先は集めない */
export function isActive(client, month) {
  return client.start <= month && (!client.end || month <= client.end);
}

/** 添付のファイル名に使う短い名前（会社の種類の語を除く） */
export function shortName(name) {
  return name.replace(/株式会社|有限会社|合同会社/g, "").trim();
}

/**
 * 先月との差と、その理由。理由は差の向きに合う行から選ぶ
 * （増なら正の行、減なら負の行。合う行が無ければ「先月と額が違います」）。
 * 正の行は、内容に「立替」を含むときだけ「立替の実費あり」、ほかは「今月の追加分あり」
 */
function diffOf(total, prev, lines) {
  if (prev === null) return { kind: "new", reason: "" };
  if (total === prev) return { kind: "same", reason: "" };
  const up = total > prev;
  const entryLines = lines.filter((l) => l.kind === "entry" && (up ? l.amount > 0 : l.amount < 0));
  let reason = "先月と額が違います";
  if (entryLines.length > 0) {
    if (!up) reason = "今月だけの値引き";
    else if (entryLines.some((l) => l.content.includes("立替"))) reason = "立替の実費あり";
    else reason = "今月の追加分あり";
  }
  return { kind: up ? "up" : "down", reason };
}

function makeDraft(item, month) {
  const label = monthLabel(month);
  return {
    to: item.email,
    cc: item.cc,
    subject: `${label}分の請求書をお送りします（${OFFICE_NAME}）`,
    body: [
      item.name,
      item.addressee,
      "",
      `いつもお世話になっております。${OFFICE_NAME}です。`,
      `${label}分の請求書を添付いたします。`,
      `ご請求額は ${yen(item.total)}（税込）です。`,
      "",
      "ご確認のほど、よろしくお願いいたします。",
      "",
      OFFICE_NAME,
    ].join("\n"),
  };
}

/**
 * 締め日の処理（手順3〜6）。2つの一覧から集め、税と端数を計算し、先月との差と
 * メールの下書きまで作る。state を書き換えず、結果（run）だけを返す。
 */
export function buildRun(s, month, closing) {
  const prev = prevMonth(month);
  const items = [];
  for (const c of s.clients) {
    if (c.closing !== closing || !isActive(c, month)) continue;
    const lines = [];
    if (c.monthly > 0) {
      lines.push({ kind: "monthly", content: c.monthlyNote || "毎月の定額分", amount: c.monthly, tax: c.monthlyTax });
    }
    for (const e of s.entries) {
      if (e.clientId === c.id && e.month === month) {
        lines.push({ kind: "entry", content: e.content, amount: e.amount, tax: e.tax });
      }
    }
    if (lines.length === 0) continue;
    const calc = computeTax(lines, c.rounding);
    const rec = s.history.find((h) => h.month === prev && h.clientId === c.id);
    const item = {
      clientId: c.id,
      name: c.name,
      addressee: c.addressee,
      email: c.email,
      cc: c.cc,
      attachment: `請求書_${month.replace("-", "")}_${shortName(c.name)}.pdf`,
      lines,
      ...calc,
      prev: rec ? rec.total : null,
    };
    item.diff = diffOf(item.total, item.prev, lines);
    item.draft = makeDraft(item, month);
    items.push(item);
  }
  const collected = new Set(items.map((i) => i.clientId));
  // 今回の処理に入らなかった今月の行（別の締め日・やめた取引先）。見落としを防ぐため数える
  const notCollected = s.entries.filter((e) => e.month === month && !collected.has(e.clientId)).length;
  return {
    month,
    closing,
    createdAt: todayStr(),
    total: items.reduce((a, i) => a + i.total, 0),
    items,
    checked: {},
    notCollected,
    hasPrev: items.some((i) => i.prev !== null),
  };
}

/**
 * 保存してある処理の結果が、今の一覧と合っているか。処理のあとに取引先や行を変えると
 * 古くなる。同じ条件でもう一度作って、中身（請求額・宛先・明細など）が同じかで調べる
 * （確認の印と作った日時は比べない）。
 */
export function isRunStale(s) {
  if (!s.run) return false;
  const fresh = buildRun(s, s.run.month, s.run.closing);
  return JSON.stringify(fresh.items) !== JSON.stringify(s.run.items);
}

/** 処理の結果を請求の記録へ残す（同じ月・同じ取引先は上書き）。次月の「先月との差」の比べ先になる */
export function recordRun(s, run) {
  const done = new Set(run.items.map((i) => i.clientId));
  s.history = s.history.filter((h) => !(h.month === run.month && done.has(h.clientId)));
  for (const i of run.items) {
    s.history.push({
      month: run.month,
      clientId: i.clientId,
      subtotal: i.subtotal,
      tax: i.tax,
      total: i.total,
      diff: DIFF_LABEL[i.diff.kind],
    });
  }
  s.run = run;
}

/* ===== CSV（BOM 付き。表計算でそのまま開ける） ===== */

function csvCell(v) {
  let s = String(v ?? "");
  // 文字列が = + - @ で始まると表計算が式として実行するため、先頭に ' を付けて無効にする
  if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  if (/[",\r\n]/.test(s)) s = `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function toCsv(rows) {
  // 先頭の BOM は、表計算が文字コードを正しく判断して日本語を化けさせないため
  return "﻿" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

export function downloadCsv(filename, text) {
  const blob = new Blob([text], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
