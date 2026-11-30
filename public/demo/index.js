import { resetState } from "./core.js";
import { $, renderShell, showStatus } from "./ui.js";

renderShell("index");

const openBtn = $("#reset-open");
const box = $("#reset-confirm");
const done = $("#reset-done");

// 取り消せない操作なので、押してすぐには消さず、もう一度確かめる
openBtn.addEventListener("click", () => {
  box.hidden = false;
  done.hidden = true;
  $("#reset-yes").focus();
});

$("#reset-no").addEventListener("click", () => {
  box.hidden = true;
  openBtn.focus();
});

$("#reset-yes").addEventListener("click", () => {
  resetState();
  box.hidden = true;
  showStatus(done, "最初の状態に戻しました。");
  openBtn.focus();
});
