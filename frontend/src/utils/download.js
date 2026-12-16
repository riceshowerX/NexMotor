/**
 * utils/download.js
 * 浏览器端保存 Blob（导出 CSV / 后续导 PDF 复用）
 */
export function saveBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename || 'download';
  document.body.appendChild(link);
  link.click();
  link.remove();
  // 立刻 revoke 在部分浏览器会中断下载，延迟释放
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/**
 * 生成 CSV 模板文本（导入用）：表头 + 一行示例
 * @param {Array<{title: string}>} columns
 * @param {Array<string>} sample
 */
export function buildCsvTemplate(columns, sample) {
  const header = columns.map((column) => column.title).join(',');
  return `\uFEFF${header}\r\n${sample.join(',')}\r\n`;
}
