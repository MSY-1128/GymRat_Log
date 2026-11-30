import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';
import { resetDiaryClipboard } from '../components/DiaryGroups';
import { displayPref, keepAddingPref, targetViewPref } from '../lib/prefs';

afterEach(() => {
  cleanup();
  // 화면 표시 설정(localStorage)과 복사한 기록은 테스트마다 비운다
  try {
    localStorage.clear();
  } catch {
    // 저장소가 없으면 무시
  }
  displayPref.reload();
  keepAddingPref.reload();
  targetViewPref.reload();
  resetDiaryClipboard();
});

// Recharts ResponsiveContainer가 jsdom에서 필요로 하는 API
class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver ??= ResizeObserverStub as unknown as typeof ResizeObserver;

// jsdom에 <dialog>의 showModal/close가 없으면 open 속성만 바꾼다(포커스 가두기는 브라우저 기능)
if (typeof HTMLDialogElement !== 'undefined') {
  const proto = HTMLDialogElement.prototype;
  if (typeof proto.showModal !== 'function') {
    proto.showModal = function (this: HTMLDialogElement) {
      this.setAttribute('open', '');
    };
  }
  if (typeof proto.close !== 'function') {
    proto.close = function (this: HTMLDialogElement) {
      this.removeAttribute('open');
    };
  }
}
