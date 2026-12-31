import { useCallback, useEffect, useRef, useState } from 'react'
import { timeAgo } from '../../../shared/format'
import type { Message, Thread } from '../../../shared/types'
import {
  api,
  errorMessage,
  refreshBadges,
  type UploadFile,
} from '../../api'
import { ChatPanel } from '../../components/Chat'
import { EmptyState, LoadingBlock, Notice, PageHeader, useToast } from '../../components/ui'
import type { Location } from '../../router'

export function CustomerMessagesPage({ location }: { location: Location }) {
  const { toast } = useToast()
  const [threads, setThreads] = useState<Thread[]>([])
  const [threadsLoading, setThreadsLoading] = useState(true)
  const [selected, setSelected] = useState(
    location.query.get('project') || 'general',
  )
  const [messages, setMessages] = useState<Message[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const selectedRef = useRef(selected)
  selectedRef.current = selected

  const loadThreads = useCallback(async (force = false) => {
    try {
      const data = await api<{ threads: Thread[] }>('/api/app/threads')
      setThreads(data.threads)
      if (force) {
        const current = selectedRef.current
        if (!data.threads.some((thread) => thread.key === current)) {
          setSelected('general')
        }
      }
    } catch {
      // The thread list is non-critical when messages fail to load.
    } finally {
      setThreadsLoading(false)
    }
  }, [])

  const loadMessages = useCallback(
    async (key: string, showSpinner = true) => {
      if (showSpinner) setLoading(true)
      try {
        const suffix = key === 'general' ? '' : `?projectId=${encodeURIComponent(key)}`
        const data = await api<{ messages: Message[] }>(`/api/app/messages${suffix}`)
        if (selectedRef.current === key) {
          setMessages(data.messages)
          setError('')
        }
      } catch (err) {
        if (showSpinner) setError(errorMessage(err))
      } finally {
        if (showSpinner) setLoading(false)
      }
    },
    [],
  )

  useEffect(() => {
    void loadThreads(true)
  }, [loadThreads])

  useEffect(() => {
    const key = location.query.get('project') || 'general'
    setSelected(key)
  }, [location.search])

  useEffect(() => {
    void (async () => {
      await loadMessages(selected)
      await loadThreads()
      refreshBadges()
    })()
    const timer = window.setInterval(() => {
      void loadMessages(selected, false)
    }, 6000)
    return () => window.clearInterval(timer)
  }, [selected, loadMessages, loadThreads])

  async function send(body: string, attachment: UploadFile | null): Promise<boolean> {
    try {
      await api('/api/app/messages', {
        method: 'POST',
        body: {
          projectId: selected === 'general' ? null : selected,
          body,
          attachment,
        },
      })
      await loadMessages(selected, false)
      await loadThreads()
      refreshBadges()
      return true
    } catch (err) {
      toast('error', errorMessage(err))
      return false
    }
  }

  const activeThread = threads.find((thread) => thread.key === selected)

  return (
    <>
      <PageHeader
        title="Messages"
        subtitle="Talk directly with the Helping Hands team about your requirements and projects."
      />
      {error && <Notice tone="error">{error}</Notice>}
      <div className="chat-layout">
        <aside className="thread-list" aria-label="Conversations">
          {threadsLoading && threads.length === 0 ? (
            <LoadingBlock text="Loading conversations…" />
          ) : threads.length === 0 ? (
            <EmptyState icon="message" title="No conversations" />
          ) : (
            threads.map((thread) => (
              <button
                key={thread.key}
                type="button"
                className={`thread-btn ${selected === thread.key ? 'active' : ''}`}
                onClick={() => setSelected(thread.key)}
              >
                <span className="thread-top">
                  <span className="thread-name">{thread.projectTitle}</span>
                  {thread.unread > 0 && (
                    <span className="side-badge">{thread.unread}</span>
                  )}
                </span>
                <span className="thread-preview">
                  {thread.lastMessage || 'No messages yet'}
                </span>
                {thread.lastAt && (
                  <span className="thread-time">{timeAgo(thread.lastAt)}</span>
                )}
              </button>
            ))
          )}
        </aside>
        <ChatPanel
          viewer="customer"
          title={activeThread?.projectTitle || 'General enquiry'}
          subtitle="Helping Hands team"
          messages={messages}
          loading={loading}
          onSend={send}
          emptyText="Ask a question, share an update or request a change. Our team will reply here."
          placeholder="Write a message to Helping Hands…"
        />
      </div>
    </>
  )
}
