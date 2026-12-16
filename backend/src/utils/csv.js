// utils/csv.js —— CSV 序列化与解析（导出给 Excel，导入来自供应商表格）
const BOM = '\uFEFF';

/**
 * 防止 CSV / Excel 公式注入。
 * 以 = + - @ 制表符 回车 开头的文本会被 Excel 当成公式执行（=HYPERLINK、DDE 等），
 * 这里统一加前缀单引号，让 Excel 按纯文本展示。
 * 纯数字（含负数）不受影响，避免把 -5 变成文本。
 */
function neutralizeFormula(text) {
  if (typeof text !== 'string') return text;
  if (!/^[=+\-@\t\r]/.test(text)) return text;
  if (/^-?\d+(\.\d+)?$/.test(text)) return text;
  return `'${text}`;
}

function escapeCell(value) {
  if (value === null || value === undefined) return '';
  const text = String(neutralizeFormula(String(value)));
  if (/[",\n\r]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

/**
 * @param {Array<{key:string,title:string}>} columns 列定义
 * @param {Array<object>} rows 数据行
 * @returns {string} 含 BOM 的 CSV 文本
 */
function toCsv(columns, rows) {
  const header = columns.map((col) => escapeCell(col.title)).join(',');
  const body = rows.map((row) => columns.map((col) => escapeCell(row[col.key])).join(',')).join('\r\n');
  return `${BOM}${header}\r\n${body}\r\n`;
}

/**
 * 解析 CSV 文本为二维数组（支持双引号包裹、字段内逗号/换行、"" 转义）。
 * 不追求处理所有边缘写法，但覆盖 Excel / WPS 导出的常见格式。
 * @param {string} text
 * @returns {string[][]}
 */
function parseCsv(text) {
  const input = String(text).replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < input.length; i += 1) {
    const char = input[i];

    if (inQuotes) {
      if (char === '"') {
        if (input[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += char;
      }
      continue;
    }

    if (char === '"') {
      inQuotes = true;
    } else if (char === ',') {
      row.push(cell);
      cell = '';
    } else if (char === '\r') {
      // 交给 \n 处理，忽略孤立 \r
      if (input[i + 1] !== '\n') {
        row.push(cell);
        cell = '';
        rows.push(row);
        row = [];
      }
    } else if (char === '\n') {
      row.push(cell);
      cell = '';
      rows.push(row);
      row = [];
    } else {
      cell += char;
    }
  }

  if (cell !== '' || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }

  // 去掉完全空白的行
  return rows.filter((line) => line.some((value) => String(value).trim() !== ''));
}

module.exports = { toCsv, parseCsv, neutralizeFormula };
