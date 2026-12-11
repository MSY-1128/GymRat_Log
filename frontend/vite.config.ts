/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// 백엔드 주소는 BACKEND_URL 환경변수로 바꿀 수 있다(기본 http://127.0.0.1:8080).
const backendUrl = process.env.BACKEND_URL ?? 'http://127.0.0.1:8080';

/**
 * 개발 서버가 받아 줄 Host 이름(그 밖의 이름은 DNS 리바인딩 방지로 막힌다).
 * - .ts.net: Tailscale(`tailscale serve`)로 내 휴대폰에서 열 때의 주소. 내 tailnet 기기만 접속할 수 있다.
 * - VITE_ALLOWED_HOSTS: 쉼표로 더 넣을 이름(선택)
 * 바인딩(루프백)은 바꾸지 않으므로 이 설정만으로 외부에 열리지는 않는다.
 */
const allowedHosts = [
  '.ts.net',
  ...(process.env.VITE_ALLOWED_HOSTS ?? '')
    .split(',')
    .map((h) => h.trim())
    .filter(Boolean),
];

export default defineConfig({
  plugins: [react()],
  server: {
    // 로그인 없는 MVP이므로 개발 서버는 루프백에만 바인딩한다.
    host: process.env.VITE_HOST ?? '127.0.0.1',
    port: 5173,
    strictPort: true,
    allowedHosts,
    // Windows 폴더를 마운트한 Docker 컨테이너에서는 파일 변경 알림이 오지 않는다.
    // 컨테이너로 띄울 때 VITE_POLL=1을 주면 폴링으로 변경을 감지한다(로컬 실행은 그대로).
    watch: process.env.VITE_POLL === '1' ? { usePolling: true, interval: 300 } : undefined,
    proxy: {
      '/api': { target: backendUrl, changeOrigin: false },
    },
  },
  preview: {
    host: '127.0.0.1',
    port: 4173,
    allowedHosts,
    proxy: {
      '/api': { target: backendUrl, changeOrigin: false },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    css: { modules: { classNameStrategy: 'non-scoped' } },
    restoreMocks: true,
  },
});
