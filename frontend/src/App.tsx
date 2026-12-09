import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router';
import { Layout } from './components/Layout';
import { Loading } from './components/QueryState';
import { RequireAuth } from './components/RequireAuth';
import { AuthPage } from './pages/AuthPage';
import { MealsPage } from './pages/MealsPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { SettingsPage } from './pages/SettingsPage';
import { TodayPage } from './pages/TodayPage';
import { WorkoutsPage } from './pages/WorkoutsPage';

// 차트 라이브러리(Recharts)는 기록 화면에서만 필요하므로 분리 로딩한다.
const HistoryPage = lazy(() => import('./pages/HistoryPage').then((m) => ({ default: m.HistoryPage })));
const BodyPage = lazy(() => import('./pages/BodyPage').then((m) => ({ default: m.BodyPage })));
const PapersPage = lazy(() => import('./pages/PapersPage').then((m) => ({ default: m.PapersPage })));
const MotionGallery = import.meta.env.DEV
  ? lazy(() => import('./pages/MotionGallery').then((m) => ({ default: m.MotionGallery })))
  : null;

export function App() {
  return (
    <Routes>
      <Route path="login" element={<AuthPage mode="login" />} />
      <Route path="signup" element={<AuthPage mode="signup" />} />
      {MotionGallery && (
        <Route
          path="dev/motions"
          element={
            <Suspense fallback={<Loading />}>
              <MotionGallery />
            </Suspense>
          }
        />
      )}
      <Route
        element={
          <RequireAuth>
            <Layout />
          </RequireAuth>
        }
      >
        <Route index element={<TodayPage />} />
        <Route path="meals" element={<MealsPage />} />
        <Route path="workouts" element={<WorkoutsPage />} />
        <Route
          path="history"
          element={
            <Suspense fallback={<Loading label="화면을 불러오는 중…" />}>
              <HistoryPage />
            </Suspense>
          }
        />
        <Route
          path="body"
          element={
            <Suspense fallback={<Loading label="화면을 불러오는 중…" />}>
              <BodyPage />
            </Suspense>
          }
        />
        <Route
          path="papers"
          element={
            <Suspense fallback={<Loading label="화면을 불러오는 중…" />}>
              <PapersPage />
            </Suspense>
          }
        />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
