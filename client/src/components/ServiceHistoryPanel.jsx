import { useEffect, useState } from 'react'

function formatTimestamp(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}

function formatResponseTime(value) {
  return Number.isFinite(value) ? value + ' ms' : '—'
}

function outcomeFor(check) {
  if (check.success) return { label: 'Successful response', tone: 'success' }
  if (check.statusCode >= 400) return { label: 'HTTP response failure', tone: 'failure' }
  if (check.statusCode >= 300) return { label: 'HTTP redirect failure', tone: 'failure' }

  const details = String(check.errorDetails || '').toLowerCase()
  if (/publicly routable|invalid service url|only http|redirect limit/.test(details)) {
    return { label: 'Check validation failure', tone: 'failure' }
  }
  if (/network|resolve|timed out|timeout|tls|cancelled|dns/.test(details)) {
    return { label: 'Network failure', tone: 'failure' }
  }
  return { label: 'Check failure', tone: 'failure' }
}

function ServiceHistoryPanel({ service, getHistory, onClose }) {
  const [checks, setChecks] = useState([])
  const [loadedServiceId, setLoadedServiceId] = useState('')
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [loadError, setLoadError] = useState('')
  const isLoading = loadedServiceId !== service._id

  useEffect(() => {
    let isCurrent = true

    getHistory(service._id)
      .then((records) => { if (isCurrent) setChecks(records) })
      .catch((error) => { if (isCurrent) setLoadError(error.message || 'Could not load health history.') })
      .finally(() => { if (isCurrent) setLoadedServiceId(service._id) })

    return () => { isCurrent = false }
  }, [service._id, getHistory])

  const refreshHistory = async () => {
    setIsRefreshing(true)
    setLoadError('')
    try {
      setChecks(await getHistory(service._id))
      setLoadedServiceId(service._id)
    } catch (error) {
      setLoadError(error.message || 'Could not refresh health history.')
    } finally {
      setIsRefreshing(false)
    }
  }

  const latestCheck = checks[0]
  const latestOutcome = latestCheck ? outcomeFor(latestCheck) : null

  return (
    <section className="history-panel" aria-labelledby="history-title" aria-busy={isLoading || isRefreshing}>
      <div className="history-panel-heading">
        <div>
          <div className="eyebrow"><span className="eyebrow-line" />RECORDED CHECKS</div>
          <h2 id="history-title">Health history</h2>
          <p>{service.name} <span aria-hidden="true">·</span> <span className="history-url">{service.url}</span></p>
        </div>
        <div className="history-panel-actions">
          <button className="button button-secondary refresh-button" type="button" onClick={refreshHistory} disabled={isLoading || isRefreshing}>
            <svg className={isRefreshing ? 'spin' : ''} viewBox="0 0 20 20" aria-hidden="true"><path d="M16.5 9a6.5 6.5 0 0 0-11.1-3.8L3.5 7M3.5 7V3.8M3.5 7h3.2M3.5 11a6.5 6.5 0 0 0 11.1 3.8L16.5 13m0 0v3.2m0-3.2h-3.2" /></svg>
            <span>{isRefreshing ? 'Refreshing' : 'Refresh history'}</span>
          </button>
          <button className="button button-secondary history-close" type="button" onClick={onClose}>Close</button>
        </div>
      </div>

      {loadError && <div className="error-banner history-error" role="alert"><span>{loadError}</span><button type="button" onClick={refreshHistory} disabled={isRefreshing}>Try again</button></div>}

      {isLoading ? (
        <div className="history-state" role="status"><span className="loading-spinner" /><span>Loading recent checks</span></div>
      ) : !loadError && checks.length === 0 ? (
        <div className="history-state history-empty">
          <strong>No health checks recorded</strong>
          <span>History will appear after the first scheduled check.</span>
        </div>
      ) : checks.length > 0 && (
        <>
          {latestCheck && (
            <div className="latest-check-card">
              <div className="latest-check-heading">
                <div><span className="history-section-label">LATEST CHECK</span><strong>{latestOutcome.label}</strong></div>
                <span className={'check-result-pill result-' + latestOutcome.tone}>{latestCheck.success ? 'Success' : 'Failure'}</span>
              </div>
              <div className="latest-check-metrics">
                <div><span>Checked</span><strong>{formatTimestamp(latestCheck.checkedAt)}</strong></div>
                <div><span>HTTP status</span><strong>{latestCheck.statusCode ?? 'No response'}</strong></div>
                <div><span>Response time</span><strong>{formatResponseTime(latestCheck.responseTime)}</strong></div>
              </div>
              {!latestCheck.success && latestCheck.errorDetails && <p className="check-error-detail">{latestCheck.errorDetails}</p>}
            </div>
          )}

          <div className="history-list-heading"><h3>Recent checks</h3><span>{checks.length} records</span></div>
          <ol className="history-list">
            {checks.map((check) => {
              const outcome = outcomeFor(check)
              return (
                <li className="history-record" key={check._id || check.checkedAt}>
                  <div className="history-record-main">
                    <span className={'history-outcome-dot outcome-' + outcome.tone} aria-hidden="true" />
                    <div><strong>{outcome.label}</strong><span>{formatTimestamp(check.checkedAt)}</span></div>
                  </div>
                  <div className="history-record-meta">
                    <span>{check.statusCode ? 'HTTP ' + check.statusCode : 'No HTTP response'}</span>
                    <span>{formatResponseTime(check.responseTime)}</span>
                  </div>
                </li>
              )
            })}
          </ol>
        </>
      )}
    </section>
  )
}

export default ServiceHistoryPanel
