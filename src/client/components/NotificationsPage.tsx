import { useCallback, useEffect, useState } from 'react'
import { timeAgo } from '../../shared/format'
import type { NotificationItem } from '../../shared/types'
import { api, errorMessage, refreshBadges } from '../api'
import { navigate } from '../router'
import { Icon, type IconName } from './icons'
import { Button, EmptyState, LoadingBlock, PageHeader, useToast } from './ui'

const typeIcons: Record<string, IconName> = {
  new_requirement: 'clipboard',
  requirement_submitted: 'checkCircle',
  requirement_accepted: 'checkCircle',
  requirement_rejected: 'alert',
  requirement_clarification: 'info',
  quotation_received: 'wallet',
  quotation_approved: 'wallet',
  quotation_accepted: 'wallet',
  quotation_rejected: 'wallet',
  quotation_changes: 'edit',
  project_created: 'folder',
  project_status: 'refresh',
  project_completed: 'checkCircle',
  project_update: 'edit',
  deliverable_ready: 'download',
  new_message: 'message',
  feedback: 'star',
  support_request: 'mail',
  welcome: 'sparkles',
}

export function NotificationsPage() {
  const { toast } = useToast()
  const [items, setItems] = useState<NotificationItem[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      const data = await api<{ notifications: NotificationItem[] }>('/api/notifications')
      setItems(data.notifications)
    } catch (error) {
      toast('error', errorMessage(error))
    } finally {
      setLoading(false)
    }
  }, [toast])

  useEffect(() => {
    void load()
  }, [load])

  async function markAll() {
    setBusy(true)
    try {
      await api('/api/notifications/read', { method: 'POST', body: { all: true } })
      await load()
      refreshBadges()
      toast('success', 'All notifications marked as read.')
    } catch (error) {
      toast('error', errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  async function open(item: NotificationItem) {
    if (!item.read) {
      try {
        await api('/api/notifications/read', {
          method: 'POST',
          body: { id: item.id },
        })
        setItems((previous) =>
          previous.map((entry) =>
            entry.id === item.id ? { ...entry, read: true } : entry,
          ),
        )
        refreshBadges()
      } catch {
        // Opening the linked page still works if marking read fails.
      }
    }
    if (item.link) navigate(item.link)
  }

  return (
    <>
      <PageHeader
        title="Notifications"
        subtitle="Updates about requirements, quotations, messages and projects."
        actions={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void markAll()}
            loading={busy}
            disabled={!items.some((item) => !item.read)}
          >
            <Icon name="check" size={15} /> Mark all as read
          </Button>
        }
      />
      {loading ? (
        <LoadingBlock text="Loading notifications…" />
      ) : items.length === 0 ? (
        <div className="panel">
          <EmptyState
            icon="bell"
            title="No notifications yet"
            text="When your requirements or projects move forward, the updates will appear here."
          />
        </div>
      ) : (
        <div className="notif-list">
          {items.map((item) => {
            const unread = !item.read
            return (
              <button
                type="button"
                key={item.id}
                className={`notif-item ${unread ? 'unread' : ''}`}
                onClick={() => void open(item)}
              >
                <span className="notif-icon">
                  <Icon name={typeIcons[item.type] || 'bell'} size={18} />
                </span>
                <span className="notif-body">
                  <span className="notif-title">
                    {item.title}
                    {unread && <i className="unread-dot" aria-label="Unread" />}
                  </span>
                  <span className="notif-text">{item.body}</span>
                  <span className="notif-time">
                    {timeAgo(item.createdAt)}
                    {item.link ? ' · Open' : ''}
                  </span>
                </span>
              </button>
            )
          })}
        </div>
      )}
    </>
  )
}
