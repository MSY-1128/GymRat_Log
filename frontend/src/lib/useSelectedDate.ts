import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { isValidDateString, todayString } from './date';

/**
 * 선택 날짜는 URL ?date=YYYY-MM-DD 로 탭 사이에 유지한다. 없으면 오늘(브라우저 시스템 날짜).
 * 날짜를 고르지 않은 상태로 자정을 넘기면 새 날짜로 바뀐다.
 */
export function useSelectedDate(): [string, (date: string) => void] {
  const [params, setParams] = useSearchParams();
  const today = useToday();
  const raw = params.get('date');
  const date = isValidDateString(raw) ? raw : today;
  const setDate = useCallback(
    (next: string) => {
      setParams(
        (prev) => {
          const p = new URLSearchParams(prev);
          if (next === todayString()) p.delete('date');
          else p.set('date', next);
          return p;
        },
        { replace: true },
      );
    },
    [setParams],
  );
  return [date, setDate];
}

/** 오늘 날짜. 자정이 지나면 다시 그린다. */
function useToday(): string {
  const [today, setToday] = useState(todayString);
  useEffect(() => {
    const now = new Date();
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1);
    const t = setTimeout(() => setToday(todayString()), midnight.getTime() - now.getTime());
    return () => clearTimeout(t);
  }, [today]);
  return today;
}

/**
 * 앱을 새로 열거나 새로고침할 때 주소에 남은 ?date를 지운다.
 * 예전에 고른 날짜(북마크·방문 기록·브라우저가 복원한 탭)에 묶이지 않고 오늘부터 보이게 한다.
 */
export function dropDateParamOnLoad(): void {
  try {
    const url = new URL(window.location.href);
    if (!url.searchParams.has('date')) return;
    url.searchParams.delete('date');
    window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
  } catch {
    // 주소를 바꿀 수 없으면 그대로 둔다
  }
}
