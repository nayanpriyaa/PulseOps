import { useCallback, useEffect, useMemo, useState } from 'react'
import { createService, deleteService, getServices, getServiceHistory } from './services/api.js'
import ServiceForm from './components/ServiceForm.jsx'
import ServiceHistoryPanel from './components/ServiceHistoryPanel.jsx'
import ServiceTable from './components/ServiceTable.jsx'
import SummaryCards from './components/SummaryCards.jsx'
import './App.css'

function App() {
  const [services, setServices] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [deletingId, setDeletingId] = useState('')
  const [selectedServiceId, setSelectedServiceId] = useState('')
  const selectedService = services.find((service) => service._id === selectedServiceId)

  const loadServices = useCallback(async ({ showLoading = false } = {}) => {
    if (showLoading) setIsLoading(true)
    else setIsRefreshing(true)
    setLoadError('')

    try {
      setServices(await getServices())
    } catch (error) {
      setLoadError(error.message || 'Could not load services.')
    } finally {
      setIsLoading(false)
      setIsRefreshing(false)
    }
  }, [])

  useEffect(() => {
    let isCurrent = true
    const fetchInitialServices = async () => {
      try {
        const records = await getServices()
        if (isCurrent) setServices(records)
      } catch (error) {
        if (isCurrent) setLoadError(error.message || 'Could not load services.')
      } finally {
        if (isCurrent) {
          setIsLoading(false)
          setIsRefreshing(false)
        }
      }
    }

    fetchInitialServices()
    return () => { isCurrent = false }
  }, [])

  const counts = useMemo(() => services.reduce((result, service) => {
    result.total += 1
    const status = ['up', 'down', 'unknown'].includes(service.status)
      ? service.status
      : 'unknown'
    result[status] += 1
    return result
  }, { total: 0, up: 0, down: 0, unknown: 0 }), [services])

  const handleCreate = async (serviceInput) => {
    await createService(serviceInput)
    await loadServices()
  }

  const handleDelete = async (service) => {
    if (!window.confirm('Delete “' + service.name + '” from the registry?')) return
    setDeletingId(service._id)
    setLoadError('')
    try {
      await deleteService(service._id)
      if (selectedServiceId === service._id) setSelectedServiceId('')
      await loadServices()
    } catch (error) {
      setLoadError(error.message || 'Could not delete this service.')
    } finally {
      setDeletingId('')
    }
  }

  return (
    <div className="app-shell">
      <aside className="sidebar" aria-label="Main navigation">
        <a className="brand" href="#overview" aria-label="PulseOps home">
          <span className="brand-mark" aria-hidden="true"><span /></span>
          <span>pulse<span className="brand-accent">ops</span></span>
        </a>
        <div className="sidebar-label">Workspace</div>
        <a className="nav-item nav-item-active" href="#services">
          <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="6" height="6" rx="1" /><rect x="14" y="4" width="6" height="6" rx="1" /><rect x="4" y="14" width="6" height="6" rx="1" /><rect x="14" y="14" width="6" height="6" rx="1" /></svg>
          <span>Services</span><span className="nav-count">{counts.total}</span>
        </a>
        <div className="sidebar-bottom">Service health</div>
      </aside>

      <main className="main-content" id="overview">
        <header className="topbar">
          <div className="breadcrumb"><span>Workspace</span><span className="breadcrumb-divider">/</span><strong>Services</strong></div>
          <div className="topbar-meta">Live service status</div>
        </header>

        <div className="page-content">
          <section className="page-heading" aria-labelledby="page-title">
            <div>
              <div className="eyebrow"><span className="eyebrow-line" />SERVICE REGISTRY</div>
              <h1 id="page-title">Services</h1>
              <p className="page-subtitle">A central view of the services registered in your workspace.</p>
            </div>
            <button className="button button-primary" type="button" onClick={() => setIsFormOpen((open) => !open)}>
              <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 4v12M4 10h12" /></svg>
              {isFormOpen ? 'Close form' : 'Add service'}
            </button>
          </section>

          {isFormOpen && <ServiceForm onSubmit={handleCreate} onCancel={() => setIsFormOpen(false)} />}
          <SummaryCards counts={counts} isLoading={isLoading} />

          <section className="registry-section" id="services" aria-labelledby="registry-title">
            <div className="section-heading">
              <div><h2 id="registry-title">Service registry</h2><p>Manage the services tracked by PulseOps.</p></div>
              <button className="button button-secondary refresh-button" type="button" onClick={() => loadServices()} disabled={isRefreshing || isLoading} aria-label="Refresh services">
                <svg className={isRefreshing ? 'spin' : ''} viewBox="0 0 20 20" aria-hidden="true"><path d="M16.5 9a6.5 6.5 0 0 0-11.1-3.8L3.5 7M3.5 7V3.8M3.5 7h3.2M3.5 11a6.5 6.5 0 0 0 11.1 3.8L16.5 13m0 0v3.2m0-3.2h-3.2" /></svg>
                <span>{isRefreshing ? 'Refreshing' : 'Refresh'}</span>
              </button>
            </div>
            {loadError && (
              <div className="error-banner" role="alert">
                <span>{loadError}</span>
                <button type="button" onClick={() => loadServices()} disabled={isRefreshing}>Try again</button>
              </div>
            )}
            <ServiceTable
              services={services}
              isLoading={isLoading}
              hasError={Boolean(loadError) && services.length === 0}
              deletingId={deletingId}
              onDelete={handleDelete}
              onAdd={() => setIsFormOpen(true)}
              onRetry={() => loadServices({ showLoading: true })}
              onViewHistory={(service) => setSelectedServiceId((current) => current === service._id ? '' : service._id)}
              selectedServiceId={selectedServiceId}
            />
            {selectedService && (
              <ServiceHistoryPanel
                key={selectedService._id}
                service={selectedService}
                getHistory={getServiceHistory}
                onClose={() => setSelectedServiceId('')}
              />
            )}
          </section>

          <footer className="page-footer">
            <span>PulseOps Service Registry</span>
            <span>Status and history reflect recorded backend checks.</span>
          </footer>
        </div>
      </main>
    </div>
  )
}

export default App
