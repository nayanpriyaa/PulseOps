const statusLabels = { up: 'Operational', down: 'Down', unknown: 'Unknown' }

function StatusBadge({ status }) {
  const safeStatus = Object.prototype.hasOwnProperty.call(statusLabels, status) ? status : 'unknown'
  return (
    <span className={'status-badge status-' + safeStatus}>
      <span className="status-dot" aria-hidden="true" />
      {statusLabels[safeStatus]}
    </span>
  )
}

export default StatusBadge
