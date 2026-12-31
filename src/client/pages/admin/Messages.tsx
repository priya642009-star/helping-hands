import { useCallback, useEffect, useRef, useState } from 'react'
import { timeAgo } from '../../../shared/format'
import type {
  CustomerSummary,
  Message,
  Thread,
} from '../../../shared/types'
import {
  api,
  errorMessage,
  refreshBadges,
  type UploadFile,
} from '../../api'
import { ChatPanel } from '../../components/Chat'
import { Icon } from '../../components/icons'
import {
  EmptyState,
  LoadingBlock,
  Notice,
  PageHeader,
  useToast,
} from '../../components/ui'
import type { Location } from '../../router'

type Conversation = {
  customer: { id: string; fullName: string; email: string }
  project: { id: string; title: string } | null
  messages: Message[]
}

type Selection = { customerId: string; projectId: string | null }

function selectionFromQuery(location: Location): Selection | null {
  const customerId = location.query.get('customer')
  if (!customerId) return null
  return { customerId, projectId: location.query.get('project') || null }
}

export function AdminMessagesPage({ location }: { location: Location }) {
  const { toast } = useToast()
  const [threads, setThreads] = useState<Thread[]>([])
  const [customers, setCustomers] = useState<CustomerSummary[]>([])
  const [threadsLoading, setThreadsLoading] = useState(true)
  const [selected, setSelected] = useState<Selection | null>(() =>
    selectionFromQuery(location),
  )
  const [conversation, setConversation] = useState<Conversation | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const selectedRef = useRef<Selection | null>(selected)
  selectedRef.current = selected

  const loadThreads = useCallback(async () => {
    try {
      const data = await api<{ threads: Thread[] }>('/api/admin/threads')
      setThreads(data.threads)
    } catch {
      // Non-critical; the conversation view still works.
    } finally {
      setThreadsLoading(false)
    }
  }, [])

  const loadCustomers = useCallback(async () => {
    try {
      const data = await api<{ items: CustomerSummary[] }>(
        '/api/admin/customers?pageSize=50',
      )
      setCustomers(data.items)
    } catch {
      // Non-critical for the conversation view.
    }
  }, [])

  const loadMessages = useCallback(
    async (target: Selection, showSpinner = true) => {
      if (showSpinner) setLoading(true)
      try {
        const params = new URLSearchParams({ customerId: target.customerId })
        if (target.projectId) params.set('projectId', target.projectId)
        const data = await api<Conversation>(`/api/admin/messages?${params.toString()}`)
        const current = selectedRef.current
        if (
          current &&
          current.customerId === target.customerId &&
          current.projectId === target.projectId
        ) {
          setConversation(data)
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
    void loadThreads()
    void loadCustomers()
  }, [loadThreads, loadCustomers])

  useEffect(() => {
    setSelected(selectionFromQuery(location))
  }, [location.search])

  useEffect(() => {
    const target = selected
    if (!target) {
      setConversation(null)
      return
    }
    void (async () => {
      await loadMessages(target)
      await loadThreads()
      refreshBadges()
    })()
    const timer = window.setInterval(() => {
      const current = selectedRef.current
      if (current) void loadMessages(current, false)
    }, 6000)
    return () => window.clearInterval(timer)
  }, [selected?.customerId, selected?.projectId, loadMessages, loadThreads])

  async function send(body: string, attachment: UploadFile | null): Promise<boolean> {
    const target = selectedRef.current
    if (!target) return false
    try {
      await api('/api/admin/messages', {
        method: 'POST',
        body: {
          customerId: target.customerId,
          projectId: target.projectId,
          body,
          attachment,
        },
      })
      await loadMessages(target, false)
      await loadThreads()
      refreshBadges()
      return true
    } catch (err) {
      toast('error', errorMessage(err))
      return false
    }
  }

  const activeThread = threads.find(
    (thread) =>
      selected &&
      thread.customerId === selected.customerId &&
      (thread.projectId || null) === selected.projectId,
  )

  return (
    <>
      <PageHeader
        title="Messages"
        subtitle="Conversations with customers. Open a thread or start a new conversation."
      />
      {error && <Notice tone="error">{error}</Notice>}
      <div className="chat-layout">
        <aside className="thread-list" aria-label="Customer conversations">
          <div className="thread-picker">
            <label className="field-label" htmlFor="start-conversation">
              Start a new conversation
            </label>
            <select
              id="start-conversation"
              className="input select"
              value={selected && !selected.projectId ? selected.customerId : ''}
              onChange={(event) => {
                const customerId = event.target.value
                if (customerId) setSelected({ customerId, projectId: null })
              }}
            >
              <option value="">Choose a customer…</option>
              {customers.map((customer) => (
                <option key={customer.id} value={customer.id}>
                  {customer.fullName} ({customer.email})
                </option>
              ))}
            </select>
          </div>
          {threadsLoading && threads.length === 0 ? (
            <LoadingBlock text="Loading threads…" />
          ) : threads.length === 0 ? (
            <div className="thread-empty">
              <Icon name="message" size={18} /> No conversations yet
            </div>
          ) : (
            threads.map((thread) => {
              const active =
                selected &&
                thread.customerId === selected.customerId &&
                (thread.projectId || null) === selected.projectId
              return (
                <button
                  key={thread.key}
                  type="button"
                  className={`thread-btn ${active ? 'active' : ''}`}
                  onClick={() =>
                    setSelected({
                      customerId: thread.customerId!,
                      projectId: thread.projectId || null,
                    })
                  }
                >
                  <span className="thread-top">
                    <span className="thread-name">
                      {thread.customerName}
                      {thread.unread > 0 && (
                        <span className="side-badge">{thread.unread}</span>
                      )}
                    </span>
                    {thread.lastAt && (
                      <span className="thread-time">{timeAgo(thread.lastAt)}</span>
                    )}
                  </span>
                  <span className="thread-preview">
                    {thread.projectId ? `${thread.projectTitle} · ` : ''}
                    {thread.lastMessage || 'No messages yet'}
                  </span>
                </button>
              )
            })
          )}
        </aside>

        {selected ? (
          <ChatPanel
            viewer="admin"
            title={conversation?.customer.fullName || activeThread?.customerName || 'Conversation'}
            subtitle={
              conversation
                ? `${conversation.customer.email}${conversation.project ? ` · ${conversation.project.title}` : ' · General enquiry'}`
                : undefined
            }
            messages={conversation?.messages || []}
            loading={loading && !conversation}
            onSend={send}
            emptyText="No messages in this conversation yet. Send the first message to the customer."
            placeholder="Reply to the customer…"
          />
        ) : (
          <section className="chat-panel chat-empty-panel">
            <EmptyState
              icon="message"
              title="Select a conversation"
              text="Pick a thread on the left or choose a customer to start a new conversation."
            />
          </section>
        )}
      </div>
    </>
  )
}
