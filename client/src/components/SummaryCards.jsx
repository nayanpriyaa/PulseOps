const metrics = [
  { key: 'total', label: 'Total services', description: 'Registered in workspace', tone: 'neutral' },
  { key: 'up', label: 'Operational', description: 'Most recent checks succeeded', tone: 'green' },
  { key: 'down', label: 'Down', description: 'Most recent checks failed', tone: 'red' },
  { key: 'unknown', label: 'Unknown', description: 'No completed check recorded', tone: 'amber' },
]

function SummaryCards({ counts, isLoading }) {
  return (
    <section className="summary-grid" aria-label="Service status summary" aria-busy={isLoading}>
      {metrics.map((metric) => (
        <article className="summary-card" key={metric.key}>
          <div className="summary-card-top">
            <span className="summary-label">{metric.label}</span>
            <span className={'metric-indicator indicator-' + metric.tone} aria-hidden="true" />
          </div>
          <div className="summary-value">{isLoading ? <span className="value-skeleton" /> : counts[metric.key]}</div>
          <div className="summary-description">{metric.description}</div>
        </article>
      ))}
    </section>
  )
}

export default SummaryCards
