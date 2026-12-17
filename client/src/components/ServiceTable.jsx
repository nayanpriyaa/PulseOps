import StatusBadge from './StatusBadge.jsx'

function formatDate(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(date)
}

function formatTimestamp(value) {
  if (!value) return 'Not checked'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Not checked'
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}

function formatResponseTime(value) {
  return Number.isFinite(value) ? value + ' ms' : '—'
}

function ServiceTable({ services, isLoading, hasError, deletingId, onDelete, onAdd, onRetry, onViewHistory, selectedServiceId }) {
  if (isLoading) {
    return (
      <div className="table-state loading-state" role="status" aria-live="polite">
        <span className="loading-spinner" />
        <div><strong>Loading services</strong><span>Fetching the registry from PulseOps.</span></div>
      </div>
    )
  }

  if (hasError) {
    return (
      <div className="table-state error-state" role="alert">
        <div className="state-icon state-icon-error">!</div>
        <h3>Couldn’t load your services</h3>
        <p>Check that the API is available, then try again.</p>
        <button className="button button-secondary" type="button" onClick={onRetry}>Try again</button>
      </div>
    )
  }

  if (services.length === 0) {
    return (
      <div className="table-state empty-state">
        <div className="state-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="3" /><path d="M8 9h8M8 13h5" /></svg></div>
        <h3>No services registered</h3>
        <p>Add a service to begin recording its health checks.</p>
        <button className="button button-primary" type="button" onClick={onAdd}>Add your first service</button>
      </div>
    )
  }

  return (
    <div className="table-wrap">
      <table>
        <thead><tr><th scope="col">Service</th><th scope="col">Status</th><th scope="col">Created</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
        <tbody>
          {services.map((service) => (
            <tr key={service._id} className={selectedServiceId === service._id ? 'service-row-selected' : undefined}>
              <td data-label="Service">
                <div className="service-cell">
                  <div className="service-avatar" aria-hidden="true">{service.name?.trim()?.charAt(0)?.toUpperCase() || 'S'}</div>
                  <div className="service-details">
                    <strong>{service.name}</strong>
                    <a href={service.url} target="_blank" rel="noopener noreferrer">{service.url}</a>
                    {service.description && <span className="service-description">{service.description}</span>}
                  </div>
                </div>
              </td>
              <td data-label="Status">
                <div className="service-monitoring">
                  <StatusBadge status={service.status} />
                  <span>Checked {formatTimestamp(service.lastCheckedAt)}</span>
                  <span>Response {formatResponseTime(service.lastResponseTime)}</span>
                </div>
              </td>
              <td data-label="Created" className="created-date">{formatDate(service.createdAt)}</td>
              <td data-label="Actions" className="actions-cell">
                <button className="icon-button history-button" type="button" onClick={() => onViewHistory(service)} aria-label={'View health history for ' + service.name} title="View health history" aria-pressed={selectedServiceId === service._id}>
                  <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 15.5V4.5M3 15.5h14M5.5 12l3-3 2.5 2 4-5" /></svg>
                </button>
                <button className="icon-button delete-button" type="button" onClick={() => onDelete(service)} disabled={deletingId === service._id} aria-label={'Delete ' + service.name} title="Delete service">
                  {deletingId === service._id ? <span className="button-spinner" /> : <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 6h12M8 6V4h4v2m2 0-.6 10H6.6L6 6m2.5 3v4m3-4v4" /></svg>}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default ServiceTable
