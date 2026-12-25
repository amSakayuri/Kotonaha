import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import styles from "../admin.module.css";
import { Library } from "./library";

export function Picker({
  onPick,
  onClose,
}: {
  onPick: (markdown: string) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return createPortal(
    <dialog
      ref={ref}
      aria-label="选择资源"
      className={styles.dialog}
      style={{ width: "min(56rem, calc(100% - 24px))" }}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div className="mb-2 flex justify-end">
        <button type="button" className={styles.action} onClick={onClose}>
          关闭资源库
        </button>
      </div>
      <Library onPick={onPick} />
    </dialog>,
    document.body,
  );
}
