import { useCallback, useEffect, useState } from 'react';
import styles from './Toast.module.css';

let nextId = 1;

/** 토스트 상태. show(문구, 행동?)로 띄운다. */
export function useToast() {
  const [message, setMessage] = useState<ToastMessage | null>(null);
  const show = useCallback((text: string, action?: ToastMessage['action']) => {
    setMessage({ text, action, id: nextId++ });
  }, []);
  const close = useCallback(() => setMessage(null), []);
  return { message, show, close };
}

export interface ToastMessage {
  text: string;
  /** 예: 삭제 되돌리기 */
  action?: { label: string; onClick: () => void };
  /** 같은 문구를 다시 띄울 때 구분용 */
  id: number;
}

/**
 * 결과 알림. 화면 아래에 떠 있다가 사라지지만, role="status"는 항상 있어 스크린리더가 읽는다.
 * 되돌리기 같은 행동이 있으면 조금 더 오래 보여 준다.
 */
export function Toast({ message, onClose }: { message: ToastMessage | null; onClose: () => void }) {
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(onClose, message.action ? 8000 : 5000);
    return () => clearTimeout(t);
  }, [message, onClose]);

  return (
    <div className={styles.region} role="status" aria-live="polite">
      {message && (
        <div key={message.id} className={styles.toast}>
          <span>{message.text}</span>
          {message.action && (
            <button
              type="button"
              className={styles.action}
              onClick={() => {
                message.action?.onClick();
                onClose();
              }}
            >
              {message.action.label}
            </button>
          )}
          <button type="button" className={styles.close} onClick={onClose} aria-label="알림 닫기">
            ×
          </button>
        </div>
      )}
    </div>
  );
}
