import { useEffect, useRef, useState } from 'react'
import { formatBytes, formatDateTime } from '../../shared/format'
import type { Message } from '../../shared/types'
import {
  ACCEPTED_FILES_ATTR,
  fileToUpload,
  type UploadFile,
} from '../api'
import { Icon } from './icons'
import { Button, Spinner } from './ui'

export function ChatPanel({
  messages,
  loading,
  title,
  subtitle,
  viewer,
  onSend,
  emptyText = 'No messages yet. Start the conversation.',
  placeholder = 'Write a message…',
}: {
  messages: Message[]
  loading: boolean
  title: string
  subtitle?: string
  viewer: 'customer' | 'admin'
  onSend: (body: string, attachment: UploadFile | null) => Promise<boolean>
  emptyText?: string
  placeholder?: string
}) {
  const [text, setText] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const listRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const element = listRef.current
    if (element) element.scrollTop = element.scrollHeight
  }, [messages.length, loading])

  async function send() {
    const body = text.trim()
    if ((!body && !file) || busy) return
    setBusy(true)
    setError('')
    try {
      const upload = file ? await fileToUpload(file) : null
      const ok = await onSend(body, upload)
      if (ok) {
        setText('')
        setFile(null)
        if (inputRef.current) inputRef.current.value = ''
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not send the message.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="chat-panel" aria-label={title}>
      <header className="chat-head">
        <div>
          <div className="chat-title">{title}</div>
          {subtitle && <div className="list-sub">{subtitle}</div>}
        </div>
      </header>
      <div className="chat-messages" ref={listRef}>
        {loading && messages.length === 0 ? (
          <div className="loading-block">
            <span className="spinner spinner-lg" />
            <span>Loading conversation…</span>
          </div>
        ) : messages.length === 0 ? (
          <div className="empty">
            <span className="empty-icon">
              <Icon name="message" size={24} />
            </span>
            <h3>No messages yet</h3>
            <p>{emptyText}</p>
          </div>
        ) : (
          messages.map((message) => {
            const mine = message.senderRole === viewer
            return (
              <div
                key={message.id}
                className={`bubble-row ${mine ? 'mine' : ''}`}
              >
                <div className="bubble">
                  {message.body && <div>{message.body}</div>}
                  {message.attachment && (
                    <a
                      className="bubble-attachment"
                      href={message.attachment.url}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <Icon name="file" size={14} /> {message.attachment.name} ·{' '}
                      {formatBytes(message.attachment.size)}
                    </a>
                  )}
                </div>
                <div className="bubble-meta">
                  {message.senderRole === 'admin' ? 'Helping Hands team' : 'Customer'}{' '}
                  · {formatDateTime(message.createdAt)}
                </div>
              </div>
            )
          })
        )}
      </div>
      <div className="chat-composer">
        {error && (
          <div className="field-error" role="alert">
            {error}
          </div>
        )}
        {file && (
          <div className="file-chip">
            <Icon name="file" size={16} />
            <span className="file-name">{file.name}</span>
            <span className="file-size">{formatBytes(file.size)}</span>
            <button
              type="button"
              className="link-btn"
              aria-label={`Remove ${file.name}`}
              onClick={() => {
                setFile(null)
                if (inputRef.current) inputRef.current.value = ''
              }}
            >
              <Icon name="close" size={15} />
            </button>
          </div>
        )}
        <div className="chat-composer-row">
          <input
            ref={inputRef}
            type="file"
            accept={ACCEPTED_FILES_ATTR}
            hidden
            onChange={(event) => {
              const selected = event.target.files?.[0] || null
              if (selected) {
                setFile(selected)
                setError('')
              }
              event.target.value = ''
            }}
          />
          <button
            type="button"
            className="icon-btn"
            onClick={() => inputRef.current?.click()}
            aria-label="Attach a file"
            title="Attach a PDF or image (up to 1.2 MB)"
          >
            <Icon name="paperclip" size={19} />
          </button>
          <textarea
            className="input textarea"
            value={text}
            rows={1}
            maxLength={4000}
            placeholder={placeholder}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault()
                void send()
              }
            }}
            aria-label="Message"
          />
          <Button
            onClick={() => void send()}
            disabled={busy || (!text.trim() && !file)}
            aria-label="Send message"
          >
            {busy ? <Spinner /> : <Icon name="send" size={17} />}
            <span className="hide-sm">Send</span>
          </Button>
        </div>
      </div>
    </section>
  )
}
