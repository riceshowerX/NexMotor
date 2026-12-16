/**
 * scripts/check-i18n.mjs
 * 校验中英语言包键位一致，并检查源码中出现的 t('...') 键是否都有定义。
 * 用法：node scripts/check-i18n.mjs   （CI 中可加 --strict 让缺失键返回非 0）
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const strict = process.argv.includes('--strict');

const flatten = (obj, prefix = '', out = new Set()) => {
  Object.entries(obj).forEach(([key, value]) => {
    const full = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === 'object' && !Array.isArray(value)) flatten(value, full, out);
    else out.add(full);
  });
  return out;
};

const loadLocale = async (name) => {
  const mod = await import(pathToFileURL(path.join(root, 'src/i18n/locales', `${name}.js`)).href);
  return flatten(mod.default);
};

const zh = await loadLocale('zh');
const en = await loadLocale('en');

const onlyZh = [...zh].filter((k) => !en.has(k)).sort();
const onlyEn = [...en].filter((k) => !zh.has(k)).sort();

// 扫描源码中的静态 t('key') / i18nKey 用法
const collectFiles = (dir, acc = []) => {
  fs.readdirSync(dir, { withFileTypes: true }).forEach((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) collectFiles(full, acc);
    else if (/\.jsx?$/.test(entry.name)) acc.push(full);
  });
  return acc;
};

const used = new Map();
collectFiles(path.join(root, 'src')).forEach((file) => {
  const source = fs.readFileSync(file, 'utf8');
  for (const match of source.matchAll(/\bt\(\s*'([a-zA-Z0-9_.]+)'/g)) {
    if (!used.has(match[1])) used.set(match[1], file);
  }
  for (const match of source.matchAll(/(?:labelKey|titleKey|descriptionKey):\s*'([a-zA-Z0-9_.]+)'/g)) {
    if (!used.has(match[1])) used.set(match[1], file);
  }
});

const missingInZh = [...used.keys()].filter((k) => !zh.has(k)).sort();
const missingInEn = [...used.keys()].filter((k) => !en.has(k)).sort();
const unused = [...zh].filter((k) => !used.has(k)).sort();

console.log(`中文键 ${zh.size} 个 / 英文键 ${en.size} 个 / 源码引用 ${used.size} 个`);

if (onlyZh.length) console.log(`\n[en 缺失] ${onlyZh.join(', ')}`);
if (onlyEn.length) console.log(`\n[zh 缺失] ${onlyEn.join(', ')}`);
if (missingInZh.length) {
  console.log(`\n[源码引用但 zh 未定义] ${missingInZh.map((k) => `${k} (${path.relative(root, used.get(k))})`).join(', ')}`);
}
if (missingInEn.length) console.log(`\n[源码引用但 en 未定义] ${missingInEn.join(', ')}`);
if (process.argv.includes('--show-unused')) console.log(`\n[定义未使用] ${unused.join(', ')}`);

const failed = onlyZh.length || onlyEn.length || missingInZh.length || missingInEn.length;
if (failed) {
  console.log('\n结果：存在不一致');
  if (strict) process.exit(1);
} else {
  console.log('\n结果：键位一致，源码引用全部有定义');
}
