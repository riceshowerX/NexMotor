/**
 * ESLint 9 扁平配置（eslint.config.js 取代原 .eslintrc.cjs）
 *
 * 与旧配置保持同等约束：
 * - eslint:recommended + plugin:react/recommended + jsx-runtime + react-hooks
 * - react-refresh/only-export-components 作为 warn，允许常量导出
 * - 3D 组件（react-three-fiber 的自定义属性）单独关闭 react/no-unknown-property
 */
import js from '@eslint/js';
import globals from 'globals';
import react from 'eslint-plugin-react';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';

export default [
  {
    ignores: ['dist/**', 'node_modules/**', 'vite.config.js', 'scripts/**'],
  },
  js.configs.recommended,
  {
    files: ['**/*.{js,jsx}'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: {
        ...globals.browser,
        ...globals.node,
      },
      parserOptions: {
        ecmaFeatures: { jsx: true },
      },
    },
    settings: { react: { version: '18.3' } },
    plugins: {
      react,
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    rules: {
      ...react.configs.recommended.rules,
      ...react.configs['jsx-runtime'].rules,
      ...reactHooks.configs.recommended.rules,
      'react/prop-types': 'off',
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
      'no-unused-vars': ['warn', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
    },
  },
  {
    // react-three-fiber 的内建元素使用 three 的自定义属性（args/position/intensity…），
    // react/no-unknown-property 无法识别，这里只对 3D 组件关闭该规则。
    files: ['src/components/viewer3d/**/*.jsx'],
    rules: { 'react/no-unknown-property': 'off' },
  },
];
