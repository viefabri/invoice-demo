// Excel（.xlsx）・CSV から「今月の請求の一覧」へ取り込む行の検査。DOM にも表計算の部品にも触れない。
// 入力は「セルの値の表」（行 × 列。文字か数）で、取り込める行と、誤りの行（直し方つき）に分ける。

import {
  BILLING_MONTHS,
  NOW_MONTH,
  isActive,
  monthLabel,
  parseAmount,
  parseTax,
  todayStr,
} from "./core.js";

export const IMPORT_LIMITS = {
  // 大きすぎるファイルは読まずに断る（画面が固まるのを防ぐ）
  bytes: 1024 * 1024,
  rows: 500,
  // 空行や書式だけの行を含めて、ここまでの行・列を超える表は読まない
  scanRows: 2000,
  cols: 50,
};

const CONTENT_MAX = 40;
// 既存の行との比べ方。id は取り込み時に付くので含めない。
// 書いた日が空のファイル（Excel で足した行など）は、書いた日を除いた項目で比べる。
const SAME_ITEM = ["clientId", "month", "content"]; // 月・相手・内容が同じ＝同じ内容の行
const SAME_AMOUNT = ["amount", "tax"]; // これも同じなら、まったく同じ行

// ダウンロードの「今月の請求の一覧」CSV と同じ見出し・同じ並び（ひな形もこの形）
export const IMPORT_HEADERS = ["書いた日", "請求する月", "相手", "内容", "金額（税抜）", "消費税"];

// 見出しの揺れを許す。比べるときは全角半角・空白をそろえる
const norm = (v) => String(v ?? "").normalize("NFKC").replace(/\s+/g, "");
const HEADER_ALIASES = {
  date: ["書いた日"],
  month: ["請求する月", "月"],
  client: ["相手", "取引先"],
  content: ["内容"],
  amount: ["金額（税抜）", "金額"],
  tax: ["消費税"],
};
const REQUIRED = [
  ["client", "相手"],
  ["content", "内容"],
  ["amount", "金額（税抜）"],
];

/**
 * ダウンロードの CSV は、= + - @ で始まる文字を式にさせないため先頭に ' を付けて書き出す。
 * 取り込むときは、その ' だけを外して元の内容に戻す（往復で ' が残らないように）。
 */
export function unprotectCell(s) {
  return /^'[=+\-@]/.test(s) ? s.slice(1) : s;
}

const pad2 = (n) => String(n).padStart(2, "0");
const isBlank = (v) => v === null || v === undefined || String(v).trim() === "";
const text = (v) => (v === null || v === undefined ? "" : String(v));

// Excel の日付は 1899-12-30 からの日数。2000〜2099 年の範囲だけを日付とみなす
const SERIAL_MIN = 36526;
const SERIAL_MAX = 73050;

function fromSerial(n) {
  const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(n) * 86400000);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() };
}

/**
 * 請求する月のセルを "YYYY-MM" にする。「2026年12月」「2026-12」「2026/12」と、
 * 日つきの書き方（2026/12/1 など）、Excel の日付セル（日数の数）を受け付ける。
 */
export function parseMonthCell(v) {
  const fail = { ok: false, error: "月の形が違います。2026年12月・2026-12・2026/12 のどれかで入れてください。" };
  if (typeof v === "number") {
    if (!Number.isFinite(v) || v < SERIAL_MIN || v > SERIAL_MAX) return fail;
    const { y, m } = fromSerial(v);
    return { ok: true, value: `${y}-${pad2(m)}` };
  }
  const s = norm(v);
  const hit = /^(\d{4})[-/年](\d{1,2})(?:月|[-/]\d{1,2})?(?:\d{1,2}日)?$/.exec(s);
  if (!hit) return fail;
  const m = Number(hit[2]);
  if (m < 1 || m > 12) return fail;
  return { ok: true, value: `${hit[1]}-${pad2(m)}` };
}

/** 書いた日のセルを "YYYY-MM-DD" にする。読めないときは null（今日の日付を使う） */
export function parseDateCell(v) {
  if (typeof v === "number") {
    if (!Number.isFinite(v) || v < SERIAL_MIN || v > SERIAL_MAX) return null;
    const { y, m, d } = fromSerial(v);
    return `${y}-${pad2(m)}-${pad2(d)}`;
  }
  const hit = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(norm(v));
  if (!hit) return null;
  const [y, m, d] = [Number(hit[1]), Number(hit[2]), Number(hit[3])];
  const real = new Date(Date.UTC(y, m - 1, d));
  if (real.getUTCMonth() !== m - 1 || real.getUTCDate() !== d) return null;
  return `${y}-${pad2(m)}-${pad2(d)}`;
}

/** 見出しの行から、各欄の列番号を引く。必要な見出しが無いときは missing に名前を入れる */
function findColumns(headerRow) {
  const cols = {};
  headerRow.forEach((cell, i) => {
    const key = norm(cell);
    for (const [name, aliases] of Object.entries(HEADER_ALIASES)) {
      if (cols[name] === undefined && aliases.some((a) => norm(a) === key)) cols[name] = i;
    }
  });
  const missing = REQUIRED.filter(([name]) => cols[name] === undefined).map(([, label]) => label);
  return { cols, missing };
}

/**
 * 1行を検査する。戻り値は { rowNo, ok, dup, warn, existing, errors, notes, raw, entry }。
 * ok は取り込める行、dup は同じ行がすでに一覧にある行（取り込まない）、
 * warn は内容が同じで金額か消費税だけが違う行がある行（既定では取り込まず、人が選ぶ）。
 * raw は画面に見せる元の文字、entry は誤りでない行の一覧の行（id は取り込み時に付ける）。
 */
function checkRow(row, rowNo, cols, state) {
  const cell = (name) => (cols[name] === undefined ? "" : (row[cols[name]] ?? ""));
  const raw = {
    client: text(cell("client")).trim(),
    content: text(cell("content")).trim(),
    amount: text(cell("amount")).trim(),
    month: text(cell("month")).trim(),
    tax: text(cell("tax")).trim(),
  };
  const errors = [];
  const notes = [];

  // 相手: 取引先の一覧の名前と同じ書き方（全角半角・空白の違いは許す）
  let client = null;
  if (raw.client === "") {
    errors.push("相手を入れてください。取引先の一覧の名前と同じ書き方にします。");
  } else {
    client = state.clients.find((c) => norm(c.name) === norm(raw.client)) ?? null;
    if (!client) {
      errors.push(`「${raw.client}」は取引先の一覧にありません。名前を取引先の一覧と同じに直すか、先に取引先を足してください。`);
    }
  }

  if (raw.content === "") errors.push("内容を入れてください。例: 打ち合わせ資料の作成（追加分）");
  else if (raw.content.length > CONTENT_MAX) errors.push(`内容は ${CONTENT_MAX} 字以内にしてください。`);

  const amount = parseAmount(isBlank(cell("amount")) ? "" : text(cell("amount")));
  if (!amount.ok) errors.push(amount.error);

  let month = NOW_MONTH;
  if (isBlank(cell("month"))) {
    notes.push(`請求する月が空なので、${monthLabel(NOW_MONTH)}にします。`);
  } else {
    const m = parseMonthCell(cell("month"));
    if (!m.ok) {
      errors.push(m.error);
      month = null;
    } else if (!BILLING_MONTHS.includes(m.value)) {
      errors.push(`請求する月は ${monthLabel(BILLING_MONTHS[0])}〜${monthLabel(BILLING_MONTHS.at(-1))} のどれかにしてください。`);
      month = null;
    } else {
      month = m.value;
    }
  }

  const tax = parseTax(cell("tax"));
  if (!tax.ok) errors.push(tax.error);
  else if (tax.defaulted) notes.push("消費税が空なので、10% にします。");

  // 取引先の期間（始めた月・やめた月）の外は、入力画面と同じく誤りにする
  if (client && month && !isActive(client, month)) {
    const range = client.end
      ? `${monthLabel(client.start)}から${monthLabel(client.end)}まで`
      : `${monthLabel(client.start)}から`;
    errors.push(`この取引先の請求は${range}です。請求する月か相手を直してください。`);
  }

  const valid = errors.length === 0;
  const fileDate = valid ? parseDateCell(cell("date")) : null;
  const entry = valid
    ? {
        clientId: client.id,
        content: unprotectCell(raw.content),
        amount: amount.value,
        month,
        tax: tax.value,
        createdAt: fileDate ?? todayStr(),
      }
    : null;
  // 既存の行と比べる（書いた日がファイルにあるときだけ書いた日も比べる）
  const sameItem = (e) => SAME_ITEM.every((k) => e[k] === entry[k]) && (!fileDate || e.createdAt === entry.createdAt);
  const same = valid ? state.entries.filter(sameItem) : [];
  // まったく同じ行がすでにあれば取り込まない。ダウンロードした一覧を直さずに取り込んでも、二重にならない
  const dup = same.some((e) => SAME_AMOUNT.every((k) => e[k] === entry[k]));
  // 内容は同じで金額か消費税だけが違う行は「注意」。直した行なら元の行が残って二重になるので、人が選ぶ
  const warn = valid && !dup && same.length > 0;
  return {
    rowNo,
    ok: valid && !dup && !warn,
    dup,
    warn,
    // 注意の行に見せる、いまの一覧の行
    existing: warn ? same[0] : null,
    errors,
    notes: valid && !dup && !warn ? notes : [],
    raw,
    entry,
  };
}

/**
 * セルの値の表（1行目が見出し）を検査する。
 * 戻り値: { fileError } か { rows, okCount, dupCount, warnCount, errorCount }
 */
export function checkGrid(grid, state) {
  const first = grid.findIndex((r) => r.some((c) => !isBlank(c)));
  if (first < 0) return { fileError: "ファイルに中身がありません。" };
  const { cols, missing } = findColumns(grid[first]);
  if (missing.length > 0) {
    return {
      fileError: `見出し「${missing.join("」「")}」が見つかりません。ひな形の1行目の見出し（${IMPORT_HEADERS.join("・")}）をそのまま使ってください。`,
    };
  }
  const rows = [];
  for (let i = first + 1; i < grid.length; i += 1) {
    if (grid[i].every(isBlank)) continue;
    rows.push(checkRow(grid[i], i + 1, cols, state));
    if (rows.length > IMPORT_LIMITS.rows) {
      return { fileError: `行が多すぎます（${IMPORT_LIMITS.rows}行まで）。ファイルを分けて取り込んでください。` };
    }
  }
  if (rows.length === 0) return { fileError: "取り込める行がありません。見出しの下に行を入れてください。" };
  const okCount = rows.filter((r) => r.ok).length;
  const dupCount = rows.filter((r) => r.dup).length;
  const warnCount = rows.filter((r) => r.warn).length;
  return { rows, okCount, dupCount, warnCount, errorCount: rows.length - okCount - dupCount - warnCount };
}
