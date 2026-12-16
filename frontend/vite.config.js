import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// 说明：three.js 只在 /viewer 路由使用，单独拆 chunk，
// 避免访问列表页时也把 1MB+ 的 3D 运行时下载下来。
export default defineConfig({
  plugins: [react()],
  server: {
    port: 3000,
    proxy: {
      '/api': {
        target: process.env.VITE_PROXY_TARGET || 'http://localhost:5000',
        changeOrigin: true,
      },
    },
  },
  build: {
    target: 'es2019',
    sourcemap: false,
    chunkSizeWarningLimit: 1000, // vendor-antd ≈981KB raw / 308KB gzip（antd+Icons+rc-*），gzip 后体积可接受
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          // three.js 不单独指定 chunk：让它跟着动态加载的 Viewer3D 一起产出，
          // 否则命中同一 chunk 的公共 helper 会被入口静态引用，导致首屏预加载 800KB+ 的 3D 运行时。
          // antd 与 @ant-design/icons 必须落在同一个 chunk：拆开会形成 chunk 间循环依赖，
          // 实测会导致图标模块先于 antd 主题初始化执行，运行时报 "Cannot read properties of undefined (reading 'primary')"。
          if (id.includes('antd') || id.includes('@ant-design') || id.includes('/rc-')) return 'vendor-antd';
          if (id.includes('react-router') || id.includes('react-dom') || id.includes('/react/')) {
            return 'vendor-react';
          }
          if (id.includes('axios') || id.includes('i18next')) return 'vendor-utils';
          return undefined;
        },
      },
    },
  },
});
