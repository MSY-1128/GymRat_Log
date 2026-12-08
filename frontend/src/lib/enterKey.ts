import type { KeyboardEvent } from 'react';

/** 한글 조합 중 Enter: 조합이 끝난 뒤(compositionend) 실행. 그 이벤트가 이미 지나간 브라우저를 위해 잠시 뒤에도 한 번 실행한다. */
function afterComposition(el: HTMLElement, run: () => void) {
  let done = false;
  const once = () => {
    if (done) return;
    done = true;
    el.removeEventListener('compositionend', once);
    run();
  };
  el.addEventListener('compositionend', once);
  setTimeout(once, 300);
}

const isModified = (e: { shiftKey: boolean; altKey: boolean; ctrlKey: boolean; metaKey: boolean }) =>
  e.shiftKey || e.altKey || e.ctrlKey || e.metaKey;

/**
 * 입력 칸에서 Enter를 누르면 run을 실행한다(검색 버튼을 누르지 않아도 되게).
 * 한글 조합 중에 누른 Enter는 조합이 끝난 뒤 실행해 마지막 글자까지 반영한다.
 * Enter의 기본 동작(바깥 폼 제출)은 막는다.
 */
export function onEnter(run: () => void) {
  return (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter' || isModified(e)) return;
    e.preventDefault();
    if (e.nativeEvent.isComposing) {
      afterComposition(e.currentTarget, run);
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

/** Enter로 제출하지 않는 입력 종류 */
const NOT_TEXT = new Set(['checkbox', 'radio', 'button', 'submit', 'reset', 'file', 'range', 'color', 'image', 'hidden']);

/**
 * 앱 전체: 폼 안 입력 칸에서 한글을 조합하던 중 누른 Enter도 폼을 제출한다(조합이 끝난 뒤, 마지막 글자까지).
 * 브라우저에 따라 조합 중 Enter는 글자만 확정하고 제출하지 않아 Enter를 두 번 눌러야 했다.
 * 각 칸에서 따로 처리한 Enter(defaultPrevented)는 건드리지 않는다. 한 번만 설치한다.
 */
let installed = false;
export function installComposingEnterSubmit(doc: Document = document): void {
  if (installed) return;
  installed = true;
  doc.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || !e.isComposing || e.defaultPrevented || isModified(e)) return;
    const t = e.target;
    if (!(t instanceof HTMLInputElement) || NOT_TEXT.has(t.type) || !t.form) return;
    e.preventDefault();
    const form = t.form;
    afterComposition(t, () => form.requestSubmit());
  });
}
