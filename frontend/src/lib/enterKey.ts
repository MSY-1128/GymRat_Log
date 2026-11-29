import type { KeyboardEvent } from 'react';

/**
 * 입력 칸에서 Enter를 누르면 run을 실행한다(검색 버튼을 누르지 않아도 되게).
 * 한글 조합 중에 누른 Enter는 조합이 끝난 뒤 실행해 마지막 글자까지 반영한다.
 * Enter의 기본 동작(바깥 폼 제출)은 막는다.
 */
export function onEnter(run: () => void) {
  return (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter' || e.shiftKey || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    if (e.nativeEvent.isComposing) {
      e.currentTarget.addEventListener('compositionend', () => run(), { once: true });
      return;
    }
    run();
  };
}

/** Enter로 이 입력 칸이 속한 폼을 제출한다(onSubmit 검사를 그대로 거친다). */
export const submitOnEnter = (e: KeyboardEvent<HTMLInputElement>) => {
  const form = e.currentTarget.form;
  onEnter(() => form?.requestSubmit())(e);
};
