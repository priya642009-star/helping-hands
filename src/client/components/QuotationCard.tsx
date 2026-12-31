import { useState } from 'react'
import { formatDate, formatDateTime, formatINR } from '../../shared/format'
import type { Quotation } from '../../shared/types'
import { api, errorMessage, refreshBadges } from '../api'
import { Icon } from './icons'
import {
  Button,
  ConfirmDialog,
  Modal,
  QuotationBadge,
  Textarea,
  useToast,
} from './ui'
import { Link } from '../router'

export function QuotationDetails({ quote }: { quote: Quotation }) {
  return (
    <div className="quote-body">
      <div className="meta-grid">
        <div>
          <div className="meta-label">Development cost</div>
          <div className="quote-cost">{formatINR(quote.cost)}</div>
        </div>
        <div>
          <div className="meta-label">Estimated timeline</div>
          <div className="meta-value">{quote.timeline}</div>
        </div>
        <div>
          <div className="meta-label">Payment terms</div>
          <div className="meta-value">{quote.paymentTerms}</div>
        </div>
      </div>
      <div>
        <div className="meta-label">Scope of work</div>
        <div className="prose">{quote.scope}</div>
      </div>
      {quote.notes && (
        <div>
          <div className="meta-label">Additional notes</div>
          <div className="prose">{quote.notes}</div>
        </div>
      )}
      {quote.status === 'modification_requested' && quote.responseNote && (
        <div className="notice notice-warn">
          <Icon name="info" size={16} />
          <div>You requested changes: {quote.responseNote}</div>
        </div>
      )}
      {quote.status === 'rejected' && quote.responseNote && (
        <div className="notice notice-error">
          <Icon name="info" size={16} />
          <div>Reason: {quote.responseNote}</div>
        </div>
      )}
    </div>
  )
}

export function QuotationCard({
  quote,
  onChanged,
}: {
  quote: Quotation
  onChanged: () => void
}) {
  const { toast } = useToast()
  const [confirm, setConfirm] = useState<'accept' | 'reject' | null>(null)
  const [modifyOpen, setModifyOpen] = useState(false)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  async function respond(
    action: 'accept' | 'reject' | 'request_modification',
    responseNote = '',
  ) {
    setBusy(true)
    try {
      await api(`/api/app/quotations/${quote.id}/respond`, {
        method: 'POST',
        body: { action, note: responseNote },
      })
      if (action === 'accept') {
        toast('success', `Quotation ${quote.id} accepted. We will start your project shortly.`)
      } else if (action === 'reject') {
        toast('info', `Quotation ${quote.id} rejected.`)
      } else {
        toast('success', 'Your change request was sent to our team.')
      }
      setConfirm(null)
      setModifyOpen(false)
      setNote('')
      refreshBadges()
      onChanged()
    } catch (error) {
      toast('error', errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <article className="quote-card">
      <div className="quote-top">
        <div>
          <div className="quote-heading">
            <span className="code-chip">{quote.id}</span>
            <QuotationBadge status={quote.status} />
          </div>
          <h4 className="quote-title">{quote.title}</h4>
          <div className="list-sub">
            Sent {formatDate(quote.sentAt || quote.createdAt)}
            {quote.requirementId ? ` · Requirement ${quote.requirementId}` : ''}
          </div>
        </div>
        <div className="quote-actions">
          <a
            className="btn btn-secondary btn-sm"
            href={`/api/app/quotations/${quote.id}/pdf`}
            download={`${quote.id}.pdf`}
          >
            <Icon name="download" size={15} /> PDF
          </a>
        </div>
      </div>
      <QuotationDetails quote={quote} />
      {quote.status === 'sent' && (
        <div className="quote-actions">
          <Button size="sm" loading={busy} onClick={() => setConfirm('accept')}>
            <Icon name="check" size={15} /> Accept quotation
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setModifyOpen(true)}
            disabled={busy}
          >
            <Icon name="edit" size={15} /> Request changes
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setConfirm('reject')}
            disabled={busy}
          >
            Reject
          </Button>
        </div>
      )}
      {quote.status === 'accepted' && (
        <div className="notice notice-success">
          <Icon name="checkCircle" size={16} />
          <div>
            Accepted{quote.respondedAt ? ` on ${formatDateTime(quote.respondedAt)}` : ''}.{' '}
            {quote.projectId ? (
              <Link to={`/app/projects/${quote.projectId}`} className="inline-link">
                View your project
              </Link>
            ) : (
              'Our team will convert it into a project shortly.'
            )}
          </div>
        </div>
      )}
      <ConfirmDialog
        open={confirm !== null}
        title={confirm === 'accept' ? 'Accept this quotation?' : 'Reject this quotation?'}
        message={
          confirm === 'accept'
            ? `You are accepting quotation ${quote.id} for ${formatINR(quote.cost)}. Our team will start your project after acceptance.`
            : `Quotation ${quote.id} will be marked as rejected. You can still message our team for a revised quote.`
        }
        confirmLabel={confirm === 'accept' ? 'Accept quotation' : 'Reject quotation'}
        tone={confirm === 'reject' ? 'danger' : 'success'}
        busy={busy}
        onCancel={() => setConfirm(null)}
        onConfirm={() => void respond(confirm === 'accept' ? 'accept' : 'reject')}
      />
      <Modal
        open={modifyOpen}
        onClose={() => {
          if (!busy) setModifyOpen(false)
        }}
        title="Request changes to this quotation"
        size="sm"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setModifyOpen(false)}
              disabled={busy}
            >
              Cancel
            </Button>
            <Button
              loading={busy}
              onClick={() => {
                if (note.trim().length < 5) {
                  toast('error', 'Tell us what you want to change (at least 5 characters).')
                  return
                }
                void respond('request_modification', note)
              }}
            >
              Send request
            </Button>
          </>
        }
      >
        <p className="dialog-text">
          Tell us what you would like to change in scope, cost, timeline or payment
          terms.
        </p>
        <Textarea
          value={note}
          onChange={(event) => setNote(event.target.value)}
          maxLength={1000}
          rows={4}
          placeholder="For example: Please include an admin dashboard and reduce the timeline to 2 weeks."
        />
      </Modal>
    </article>
  )
}
