import {
  createContext,
  forwardRef,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react'
import { createPortal } from 'react-dom'
import { formatBytes } from '../../shared/format'
import {
  PRIORITY_LABELS,
  PROJECT_STATUS_LABELS,
  QUOTATION_STATUS_LABELS,
  REQUIREMENT_STATUS_LABELS,
  type Priority,
  type ProjectStatus,
  type QuotationStatus,
  type RequirementStatus,
} from '../../shared/types'
import {
  ACCEPTED_FILES_ATTR,
  ACCEPTED_FILE_TYPES,
  ACCEPTED_FILES_LABEL,
  MAX_FILE_BYTES,
  MAX_FILE_LABEL,
} from '../api'
import { Icon, type IconName } from './icons'

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ')
}

// ---------------------------------------------------------------------------
// Brand
// ---------------------------------------------------------------------------

export function Logo() {
  return (
    <span className="brand">
      <span className="brand-mark" aria-hidden="true">
        <svg viewBox="0 0 32 32" width="22" height="22" fill="none">
          <path
            d="M9.5 20.5a5.5 5.5 0 010-11M22.5 11.5a5.5 5.5 0 010 11"
            stroke="currentColor"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          <path
            d="M10.5 16h11"
            stroke="currentColor"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          <circle cx="16" cy="16" r="2.3" fill="currentColor" />
        </svg>
      </span>
      <span className="brand-text">
        Helping<span>Hands</span>
      </span>
    </span>
  )
}

// ---------------------------------------------------------------------------
// Loading
// ---------------------------------------------------------------------------

export function Spinner() {
  return <span className="spinner" aria-hidden="true" />
}

export function LoadingBlock({ text = 'Loading…' }: { text?: string }) {
  return (
    <div className="loading-block" role="status">
      <span className="spinner spinner-lg" />
      <span>{text}</span>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Buttons and form controls
// ---------------------------------------------------------------------------

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'light' | 'success'
  size?: 'sm' | 'md' | 'lg'
  loading?: boolean
  block?: boolean
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  block = false,
  className = '',
  children,
  disabled,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cx(
        'btn',
        `btn-${variant}`,
        `btn-${size}`,
        block && 'btn-block',
        className,
      )}
      disabled={disabled || loading}
      {...rest}
    >
      {loading && <span className="spinner" aria-hidden="true" />}
      {children}
    </button>
  )
}

export function Field({
  label,
  hint,
  error,
  required,
  children,
  className,
}: {
  label: string
  hint?: string
  error?: string
  required?: boolean
  children: ReactNode
  className?: string
}) {
  return (
    <label className={cx('field', error && 'has-error', className)}>
      <span className="field-label">
        {label}
        {required && <em aria-hidden="true">*</em>}
      </span>
      {children}
      {error ? (
        <span className="field-error">{error}</span>
      ) : hint ? (
        <span className="field-hint">{hint}</span>
      ) : null}
    </label>
  )
}

export const Input = forwardRef<
  HTMLInputElement,
  InputHTMLAttributes<HTMLInputElement>
>(function Input({ className = '', ...rest }, ref) {
  return <input ref={ref} {...rest} className={cx('input', className)} />
})

export const Textarea = forwardRef<
  HTMLTextAreaElement,
  TextareaHTMLAttributes<HTMLTextAreaElement>
>(function Textarea({ className = '', ...rest }, ref) {
  return <textarea ref={ref} {...rest} className={cx('input textarea', className)} />
})

export const Select = forwardRef<
  HTMLSelectElement,
  SelectHTMLAttributes<HTMLSelectElement>
>(function Select({ className = '', children, ...rest }, ref) {
  return (
    <select ref={ref} {...rest} className={cx('input select', className)}>
      {children}
    </select>
  )
})

// ---------------------------------------------------------------------------
// Badges
// ---------------------------------------------------------------------------

type BadgeTone =
  | 'neutral'
  | 'blue'
  | 'green'
  | 'amber'
  | 'red'
  | 'violet'
  | 'cyan'

export function Badge({
  tone = 'neutral',
  children,
  className,
}: {
  tone?: BadgeTone
  children: ReactNode
  className?: string
}) {
  return <span className={cx('badge', `badge-${tone}`, className)}>{children}</span>
}

const requirementTones: Record<RequirementStatus, BadgeTone> = {
  draft: 'neutral',
  submitted: 'blue',
  under_review: 'violet',
  clarification_requested: 'amber',
  quotation_sent: 'cyan',
  approved: 'green',
  rejected: 'red',
  converted: 'green',
}

export function RequirementBadge({ status }: { status: RequirementStatus }) {
  return (
    <Badge tone={requirementTones[status] || 'neutral'}>
      {REQUIREMENT_STATUS_LABELS[status] || status}
    </Badge>
  )
}

const quotationTones: Record<QuotationStatus, BadgeTone> = {
  draft: 'neutral',
  sent: 'amber',
  accepted: 'green',
  rejected: 'red',
  modification_requested: 'violet',
}

export function QuotationBadge({ status }: { status: QuotationStatus }) {
  return (
    <Badge tone={quotationTones[status] || 'neutral'}>
      {QUOTATION_STATUS_LABELS[status] || status}
    </Badge>
  )
}

const projectTones: Record<ProjectStatus, BadgeTone> = {
  requirement_submitted: 'blue',
  under_review: 'violet',
  quotation_sent: 'cyan',
  awaiting_approval: 'amber',
  approved: 'blue',
  development_started: 'cyan',
  in_progress: 'blue',
  testing: 'violet',
  ready_for_delivery: 'amber',
  completed: 'green',
  cancelled: 'red',
}

export function ProjectBadge({ status }: { status: ProjectStatus }) {
  return (
    <Badge tone={projectTones[status] || 'neutral'}>
      {PROJECT_STATUS_LABELS[status] || status}
    </Badge>
  )
}

const priorityTones: Record<Priority, BadgeTone> = {
  low: 'neutral',
  medium: 'blue',
  high: 'amber',
  urgent: 'red',
}

export function PriorityBadge({ priority }: { priority: Priority }) {
  return (
    <Badge tone={priorityTones[priority] || 'neutral'}>
      {PRIORITY_LABELS[priority] || priority}
    </Badge>
  )
}

// ---------------------------------------------------------------------------
// Modal and confirmation dialog
// ---------------------------------------------------------------------------

export function Modal({
  open,
  onClose,
  title,
  children,
  footer,
  size = 'md',
}: {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
  footer?: ReactNode
  size?: 'sm' | 'md' | 'lg'
}) {
  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = previous
    }
  }, [open, onClose])

  if (!open) return null
  return createPortal(
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        className={`modal modal-${size}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <header className="modal-head">
          <h3>{title}</h3>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close"
          >
            <Icon name="close" size={18} />
          </button>
        </header>
        <div className="modal-body">{children}</div>
        {footer && <footer className="modal-foot">{footer}</footer>}
      </div>
    </div>,
    document.body,
  )
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'primary',
  busy = false,
  onConfirm,
  onCancel,
}: {
  open: boolean
  title: string
  message: ReactNode
  confirmLabel?: string
  cancelLabel?: string
  tone?: 'primary' | 'danger' | 'success'
  busy?: boolean
  onConfirm: () => void
  onCancel: () => void
}) {
  return (
    <Modal
      open={open}
      onClose={() => {
        if (!busy) onCancel()
      }}
      title={title}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onCancel} disabled={busy}>
            {cancelLabel}
          </Button>
          <Button
            variant={tone === 'danger' ? 'danger' : tone === 'success' ? 'success' : 'primary'}
            loading={busy}
            onClick={onConfirm}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="dialog-text">{message}</div>
    </Modal>
  )
}

// ---------------------------------------------------------------------------
// Toasts
// ---------------------------------------------------------------------------

type ToastKind = 'success' | 'error' | 'info'
type ToastItem = { id: number; kind: ToastKind; message: string }

const ToastContext = createContext<{
  toast: (kind: ToastKind, message: string) => void
}>({ toast: () => {} })

export function useToast() {
  return useContext(ToastContext)
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([])
  const dismiss = useCallback((id: number) => {
    setToasts((list) => list.filter((item) => item.id !== id))
  }, [])
  const toast = useCallback(
    (kind: ToastKind, message: string) => {
      const id = Date.now() + Math.random()
      setToasts((list) => [...list.slice(-3), { id, kind, message }])
      window.setTimeout(() => dismiss(id), 5000)
    },
    [dismiss],
  )
  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div className="toast-stack" aria-live="polite">
        {toasts.map((item) => (
          <div key={item.id} className={`toast toast-${item.kind}`} role="status">
            <Icon
              name={
                item.kind === 'success'
                  ? 'checkCircle'
                  : item.kind === 'error'
                    ? 'alert'
                    : 'info'
              }
              size={18}
            />
            <span>{item.message}</span>
            <button
              type="button"
              className="toast-close"
              onClick={() => dismiss(item.id)}
              aria-label="Dismiss"
            >
              <Icon name="close" size={14} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

// ---------------------------------------------------------------------------
// Notices, empty states, pagination, progress
// ---------------------------------------------------------------------------

export function Notice({
  tone = 'info',
  children,
}: {
  tone?: 'info' | 'warn' | 'success' | 'error'
  children: ReactNode
}) {
  return (
    <div className={`notice notice-${tone}`}>
      <Icon
        name={
          tone === 'success'
            ? 'checkCircle'
            : tone === 'error' || tone === 'warn'
              ? 'alert'
              : 'info'
        }
        size={16}
      />
      <div>{children}</div>
    </div>
  )
}

export function EmptyState({
  icon = 'sparkles',
  title,
  text,
  action,
}: {
  icon?: IconName
  title: string
  text?: string
  action?: ReactNode
}) {
  return (
    <div className="empty">
      <span className="empty-icon">
        <Icon name={icon} size={24} />
      </span>
      <h3>{title}</h3>
      {text && <p>{text}</p>}
      {action && <div className="empty-action">{action}</div>}
    </div>
  )
}

export function Pagination({
  page,
  pageSize,
  total,
  onChange,
}: {
  page: number
  pageSize: number
  total: number
  onChange: (page: number) => void
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize))
  if (pages <= 1) return null
  return (
    <div className="pagination">
      <span>
        Showing {(page - 1) * pageSize + 1}–{Math.min(total, page * pageSize)} of{' '}
        {total}
      </span>
      <div className="pager">
        <Button
          variant="secondary"
          size="sm"
          disabled={page <= 1}
          onClick={() => onChange(page - 1)}
        >
          <Icon name="arrowLeft" size={15} /> Prev
        </Button>
        <span>
          Page {page} of {pages}
        </span>
        <Button
          variant="secondary"
          size="sm"
          disabled={page >= pages}
          onClick={() => onChange(page + 1)}
        >
          Next <Icon name="arrowRight" size={15} />
        </Button>
      </div>
    </div>
  )
}

export function ProgressBar({
  value,
  large = false,
  label,
}: {
  value: number
  large?: boolean
  label?: string
}) {
  const safe = Math.min(100, Math.max(0, Math.round(value)))
  return (
    <div
      className={cx('progress', large && 'progress-lg')}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={safe}
      aria-label={label || 'Progress'}
    >
      <span style={{ width: `${safe}%` }} />
    </div>
  )
}

// ---------------------------------------------------------------------------
// File drop
// ---------------------------------------------------------------------------

export function FileDrop({
  files,
  onChange,
  maxFiles = 4,
  imagesOnly = false,
  onError,
  hint,
}: {
  files: File[]
  onChange: (files: File[]) => void
  maxFiles?: number
  imagesOnly?: boolean
  onError?: (message: string) => void
  hint?: string
}) {
  const [dragging, setDragging] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const allowed = imagesOnly
    ? ACCEPTED_FILE_TYPES.filter((type) => type.startsWith('image/'))
    : ACCEPTED_FILE_TYPES
  const acceptAttr = imagesOnly
    ? allowed.join(',')
    : ACCEPTED_FILES_ATTR
  const label = imagesOnly
    ? 'PNG, JPG, GIF or WEBP images up to 1.2 MB'
    : ACCEPTED_FILES_LABEL

  function addFiles(list: FileList | File[] | null) {
    if (!list) return
    const next = [...files]
    for (const file of Array.from(list)) {
      if (next.length >= maxFiles) {
        onError?.(`You can add up to ${maxFiles} file${maxFiles > 1 ? 's' : ''}.`)
        break
      }
      if (!allowed.includes(file.type)) {
        onError?.(`${file.name} is not a supported file type. Use ${label}.`)
        continue
      }
      if (file.size > MAX_FILE_BYTES) {
        onError?.(`${file.name} is larger than ${MAX_FILE_LABEL}.`)
        continue
      }
      next.push(file)
    }
    onChange(next)
  }

  return (
    <div>
      <div
        className={cx('dropzone', dragging && 'dragging')}
        role="button"
        tabIndex={0}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            inputRef.current?.click()
          }
        }}
        onDragOver={(event) => {
          event.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault()
          setDragging(false)
          addFiles(event.dataTransfer.files)
        }}
      >
        <span className="dropzone-icon">
          <Icon name="upload" size={20} />
        </span>
        <p>
          <strong>Drag and drop files here</strong> or click to browse
        </p>
        <small>{hint || `${label}. Up to ${maxFiles} file${maxFiles > 1 ? 's' : ''}.`}</small>
        <input
          ref={inputRef}
          type="file"
          accept={acceptAttr}
          multiple={maxFiles > 1}
          hidden
          onChange={(event) => {
            addFiles(event.target.files)
            event.target.value = ''
          }}
        />
      </div>
      {files.length > 0 && (
        <div className="file-chips">
          {files.map((file, index) => (
            <div className="file-chip" key={`${file.name}-${index}`}>
              <Icon name="file" size={16} />
              <span className="file-name">{file.name}</span>
              <span className="file-size">{formatBytes(file.size)}</span>
              <button
                type="button"
                className="link-btn"
                aria-label={`Remove ${file.name}`}
                onClick={() => onChange(files.filter((_, i) => i !== index))}
              >
                <Icon name="close" size={15} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Page helpers
// ---------------------------------------------------------------------------

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string
  subtitle?: string
  actions?: ReactNode
}) {
  return (
    <div className="page-head">
      <div>
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </div>
  )
}

const statTones = ['blue', 'violet', 'amber', 'green', 'cyan', 'red'] as const

export function StatCard({
  label,
  value,
  icon,
  tone = 'blue',
}: {
  label: string
  value: string | number
  icon: IconName
  tone?: (typeof statTones)[number]
}) {
  return (
    <div className="stat-card">
      <span className={`stat-icon tone-${tone}`}>
        <Icon name={icon} size={21} />
      </span>
      <div className="stat-text">
        <div className="stat-value">{value}</div>
        <div className="stat-label">{label}</div>
      </div>
    </div>
  )
}

export function StarRating({
  value,
  onChange,
  size = 22,
}: {
  value: number
  onChange?: (value: number) => void
  size?: number
}) {
  if (!onChange) {
    return (
      <span className="stars" aria-label={`${value} out of 5 stars`}>
        {[1, 2, 3, 4, 5].map((n) => (
          <span key={n} className={n <= value ? 'star-on' : 'star-off'}>
            <Icon name="star" size={size} />
          </span>
        ))}
      </span>
    )
  }
  return (
    <span className="stars stars-input">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          type="button"
          key={n}
          className={cx('star-btn', n <= value ? 'star-on' : 'star-off')}
          onClick={() => onChange(n)}
          aria-label={`${n} star${n > 1 ? 's' : ''}`}
          aria-pressed={n <= value}
        >
          <Icon name="star" size={size} />
        </button>
      ))}
    </span>
  )
}
