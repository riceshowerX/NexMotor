module.exports = {
  root: true,
  env: { browser: true, es2022: true, node: true },
  extends: [
    'eslint:recommended',
    'plugin:react/recommended',
    'plugin:react/jsx-runtime',
    'plugin:react-hooks/recommended',
  ],
  parserOptions: { ecmaVersion: 'latest', sourceType: 'module', ecmaFeatures: { jsx: true } },
  settings: { react: { version: '18.3' } },
  plugins: ['react-refresh'],
  ignorePatterns: ['dist', 'node_modules', 'vite.config.js'],
  overrides: [
    {
      // react-three-fiber 的内建元素使用 three 的自定义属性（args/position/intensity…），
      // react/no-unknown-property 无法识别，这里只对 3D 组件关闭该规则。
      files: ['src/components/viewer3d/**/*.jsx'],
      rules: { 'react/no-unknown-property': 'off' },
    },
  ],
  rules: {
    'react/prop-types': 'off',
    'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
    'no-unused-vars': ['warn', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
  },
};
