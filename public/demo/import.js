import { commit, getState, monthLabel, nextId, num, taxLabel } from "./core.js";
import { IMPORT_LIMITS, checkGrid } from "./importer.js";
import { $, h, renderShell, showStatus } from "./ui.js";

// 取り込みも「人が手順2で決める」ものなので、今月の請求の一覧の仲間として見せる
renderShell("entries");
const state = getState();

const fileInput = $("#import-file");
const errorBox = $("#file-error");
const doneBox = $("#done");
const preview = $("#preview");

/** 読み取りの部品は、取り込みを使うときだけ読み込む（同梱のファイルで、外へは出ない） */
let xlsxPromise = null;
function loadXlsx() {
  if (!xlsxPromise) {
    xlsxPromise = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "vendor/xlsx.mini.min.js";
      s.onload = () => resolve(window.XLSX);
      s.onerror = () => reject(new Error("読み取りの部品を読み込めませんでした。"));
      document.head.append(s);
    });
  }
  return xlsxPromise;
}

/** 利用者に見せてよい失敗（直し方つき）。それ以外の例外は一般の文にして詳細を出さない */
class FileProblem extends Error {}

const WARN_TEXT =
  "一覧に同じ内容の行があります（金額か消費税が違います）。直した行なら、取り込んだあとに前の行を今月の請求の一覧で消してください。";

/** CSV の文字コード: まず UTF-8、だめなら Shift_JIS（日本語の Excel が「CSV」で保存する形） */
function decodeCsv(bytes) {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("shift_jis").decode(bytes);
  }
}

/** 表計算のシートを「セルの値の表」にする。数式のセルは計算済みの値を読む */
function sheetToGrid(XLSX, ws) {
  if (!ws || !ws["!ref"]) return [];
  const range = XLSX.utils.decode_range(ws["!ref"]);
  if (range.e.r + 1 > IMPORT_LIMITS.scanRows) {
    throw new FileProblem(`行が多すぎます（${IMPORT_LIMITS.rows}行まで）。ファイルを分けて取り込んでください。`);
  }
  if (range.e.c + 1 > IMPORT_LIMITS.cols) {
    throw new FileProblem(`列が多すぎます（${IMPORT_LIMITS.cols}列まで）。ひな形の列だけにしてください。`);
  }
  const grid = [];
  for (let r = 0; r <= range.e.r; r += 1) {
    const row = [];
    for (let c = 0; c <= range.e.c; c += 1) {
      const cell = ws[XLSX.utils.encode_cell({ r, c })];
      if (!cell) row.push("");
      // 数（日付のセルを含む）はそのまま数で渡す。月・日付の判定は importer.js が行う
      else if (cell.t === "n") row.push(cell.v);
      else if (cell.t === "s") row.push(cell.v);
      // 真偽・エラー値などは見えている文字で渡し、検査で誤りにする
      else row.push(cell.w ?? String(cell.v ?? ""));
    }
    grid.push(row);
  }
  return grid;
}

async function readFile(file) {
  const name = file.name.toLowerCase();
  const isCsv = name.endsWith(".csv");
  if (!isCsv && !name.endsWith(".xlsx")) {
    throw new FileProblem("取り込めるのは .xlsx と .csv のファイルです。Excel で「名前を付けて保存」から .xlsx か CSV にしてください。");
  }
  if (file.size > IMPORT_LIMITS.bytes) {
    throw new FileProblem("ファイルが大きすぎます（1MB まで）。行を分けてから取り込んでください。");
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  // .xlsx は zip なので先頭が PK。違うものは部品に渡さずここで断る
  if (!isCsv && !(bytes[0] === 0x50 && bytes[1] === 0x4b)) {
    throw new FileProblem("Excel のファイルとして読めません。.xlsx で保存し直してください。");
  }
  const XLSX = await loadXlsx();
  // sheetRows: 巨大なシートを最後まで読まないための歯止め（超えたら sheetToGrid が断る）
  const options = { sheetRows: IMPORT_LIMITS.scanRows + 1, cellFormula: false, cellHTML: false, cellStyles: false };
  let wb;
  try {
    // CSV は raw で文字のまま読む（「2026-12」が日付に変わるのを防ぐ）
    wb = isCsv
      ? XLSX.read(decodeCsv(bytes), { ...options, type: "string", raw: true })
      : XLSX.read(bytes, { ...options, type: "array" });
  } catch {
    throw new FileProblem("ファイルを読めませんでした。Excel（.xlsx）か CSV で保存し直してください。");
  }
  // 部品は読めない入力を CSV として読もうとする（先頭だけ PK の文字列など）。本物の .xlsx だけを通す
  if (!isCsv && wb.bookType !== "xlsx") {
    throw new FileProblem("Excel のファイルとして読めません。.xlsx で保存し直してください。");
  }
  return sheetToGrid(XLSX, wb.Sheets[wb.SheetNames[0]]);
}

function clearMessages() {
  errorBox.hidden = true;
  doneBox.hidden = true;
  preview.replaceChildren();
}

function renderPreview(result) {
  const { rows, okCount, dupCount, warnCount, errorCount } = result;
  const okRows = rows.filter((r) => r.ok);
  // 注意の行のうち、人が「この行も取り込む」と選んだ行。既定は空（何も選ばなければ取り込まない）
  const picked = new Set();

  const importBtn = h("button", { type: "button", class: "d-btn", id: "import-go" });
  const refreshButton = () => {
    const n = okRows.length + picked.size;
    importBtn.textContent = `${n}行を取り込む`;
    importBtn.disabled = n === 0;
  };
  refreshButton();

  const body = rows.map((r) =>
    h(
      "tr",
      { class: r.ok ? "row-ok" : r.dup ? "row-dup" : r.warn ? "row-warn" : "row-ng" },
      h("td", { "data-label": "行", class: "nw" }, `${r.rowNo}行目`),
      h(
        "td",
        { "data-label": "判定", class: "nw" },
        h(
          "div",
          {},
          h("span", { class: r.ok ? "d-ok" : r.dup ? "d-dup" : r.warn ? "d-warn" : "d-ng" }, r.ok ? "○ 取り込める" : r.dup ? "＝ すでに一覧にあります" : r.warn ? "△ 注意" : "× 誤り"),
          r.warn
            ? h(
                "label",
                { class: "d-pick" },
                h("input", {
                  type: "checkbox",
                  class: "d-check",
                  "aria-label": `${r.rowNo}行目：この行も取り込む`,
                  onchange: (ev) => {
                    if (ev.target.checked) picked.add(r.rowNo);
                    else picked.delete(r.rowNo);
                    refreshButton();
                  },
                }),
                "この行も取り込む",
              )
            : null,
        ),
      ),
      h("td", { "data-label": "相手" }, r.raw.client),
      // 誤りでない行は、読み取った後の形（先頭の ' を外した内容など）を見せる
      h("td", { "data-label": "内容" }, r.entry ? r.entry.content : r.raw.content),
      h("td", { "data-label": "金額（税抜）", class: "amount" }, r.entry ? `${num(r.entry.amount)} 円` : r.raw.amount),
      h("td", { "data-label": "請求する月", class: "nw" }, r.entry ? monthLabel(r.entry.month) : r.raw.month),
      h("td", { "data-label": "消費税", class: "nw" }, r.entry ? taxLabel(r.entry.tax) : r.raw.tax),
      h(
        "td",
        { "data-label": "直し方" },
        h(
          "div",
          {},
          r.dup
            ? h("span", { class: "d-sub d-line" }, "同じ行が一覧にあるので、取り込みません。")
            : r.warn
              ? [
                  h("span", { class: "d-warn-text d-line" }, WARN_TEXT),
                  h("span", { class: "d-sub d-line" }, `いまの一覧の行: ${num(r.existing.amount)} 円・消費税 ${taxLabel(r.existing.tax)}`),
                ]
              : r.ok && r.notes.length === 0
              ? h("span", { class: "d-sub d-line" }, "問題ありません。")
              : [...r.errors, ...r.notes].map((m) => h("span", { class: r.ok ? "d-sub d-line" : "d-ng-text d-line" }, m)),
        ),
      ),
    ),
  );

  importBtn.addEventListener("click", () => {
    // 取り込むのは、問題のない行と、人が選んだ注意の行（誤り・すでにある行は入れない）
    const chosen = rows.filter((r) => r.ok || picked.has(r.rowNo));
    for (const r of chosen) state.entries.push({ id: nextId("e"), ...r.entry });
    commit();
    preview.replaceChildren();
    fileInput.value = "";
    showStatus(doneBox, `${chosen.length}行を取り込みました。`);
    doneBox.append(" ", h("a", { href: "entries.html" }, "今月の請求の一覧を見る"));
  });
  const cancelBtn = h("button", { type: "button", class: "d-btn ghost", id: "import-cancel" }, "取り込まない");
  cancelBtn.addEventListener("click", () => {
    clearMessages();
    fileInput.value = "";
    showStatus(doneBox, "取り込みませんでした。一覧は変わっていません。", { warn: true });
  });

  // h() は null の子を読み飛ばす。replaceChildren に null を直接渡すと「null」という文字になるため、必ず h() で包む
  preview.replaceChildren(
    h(
      "div",
      {},
    h(
      "p",
      { class: "d-summary", id: "import-summary" },
      h("span", {}, h("span", { class: "key" }, "取り込める"), `${okCount}行`),
      h("span", {}, h("span", { class: "key" }, "注意"), `${warnCount}行`),
      h("span", {}, h("span", { class: "key" }, "すでにある"), `${dupCount}行`),
      h("span", {}, h("span", { class: "key" }, "誤り"), `${errorCount}行`),
    ),
    dupCount > 0 ? h("p", { class: "d-sub" }, "すでに一覧にある行は取り込みません（月・相手・内容・金額・消費税がすべて同じ行）。") : null,
    warnCount > 0 ? h("p", { class: "d-sub" }, "注意の行は、確認して「この行も取り込む」に印を付けた行だけ取り込みます。") : null,
    errorCount > 0
      ? h("p", { class: "d-sub" }, "誤りの行は取り込みません。直す場合は、Excel で直してからもう一度ファイルを選びます。")
      : null,
    h(
      "table",
      { class: "d-table", id: "import-table" },
      h(
        "thead",
        {},
        h("tr", {}, ["行", "判定", "相手", "内容", "金額（税抜）", "請求する月", "消費税", "直し方"].map((t) => h("th", { class: t === "金額（税抜）" ? "num" : null }, t))),
      ),
      h("tbody", {}, body),
    ),
    h("div", { class: "d-row" }, importBtn, cancelBtn),
    ),
  );
}

fileInput.addEventListener("change", async () => {
  clearMessages();
  const file = fileInput.files[0];
  if (!file) return;
  try {
    const result = checkGrid(await readFile(file), state);
    if (result.fileError) throw new FileProblem(result.fileError);
    renderPreview(result);
  } catch (e) {
    // 直し方のある失敗だけを見せ、想定外の例外の中身（部品の内部の文）は出さない
    showStatus(errorBox, e instanceof FileProblem ? e.message : "ファイルを読めませんでした。.xlsx か CSV で保存し直してください。", { warn: true });
    fileInput.value = "";
  }
});
