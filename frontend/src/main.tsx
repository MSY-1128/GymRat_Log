import { QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';
import { createQueryClient } from './api/queryClient';
import { App } from './App';
import { dropDateParamOnLoad } from './lib/useSelectedDate';
import { initTheme } from './lib/theme';
import './styles/global.css';

initTheme();
// 새로 열거나 새로고침하면 오늘(시스템 날짜)부터 보여 준다. 탭 사이 이동에서는 고른 날짜를 유지한다
dropDateParamOnLoad();
const queryClient = createQueryClient();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);
