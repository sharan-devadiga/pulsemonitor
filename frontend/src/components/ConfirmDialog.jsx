import { Button } from "./Button.jsx";
import { Modal } from "./Modal.jsx";

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  tone = "danger",
  loading = false,
  onConfirm,
  onClose,
  children,
  confirmDisabled = false,
}) {
  return (
    <Modal
      open={open}
      title={title}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose} disabled={loading}>
            Cancel
          </Button>
          <Button variant={tone} onClick={onConfirm} loading={loading} disabled={confirmDisabled}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      {description ? <p className="text-sm text-muted">{description}</p> : null}
      {children}
    </Modal>
  );
}
