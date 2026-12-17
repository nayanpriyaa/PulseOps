const configuredBaseUrl = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000'
const apiBaseUrl = configuredBaseUrl.replace(/\/+$/, '')

async function request(path, options = {}) {
  let response

  try {
    response = await fetch(apiBaseUrl + path, {
      ...options,
      headers: {
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...options.headers,
      },
    })
  } catch {
    const error = new Error('Unable to reach the PulseOps API at ' + apiBaseUrl + '. Check that the backend is running.')
    error.kind = 'network'
    throw error
  }

  let payload
  try {
    payload = await response.json()
  } catch {
    throw new Error('The API returned an unreadable response (' + response.status + ').')
  }

  if (!response.ok || payload.success === false) {
    const error = new Error(payload.error?.message || 'Request failed (' + response.status + ').')
    error.kind = 'http'
    error.status = response.status
    error.details = payload.error?.details || []
    throw error
  }

  return payload.data
}

export async function getServices() {
  const data = await request('/api/services')
  return Array.isArray(data?.services) ? data.services : []
}

export async function getServiceHistory(serviceId, { limit = 20 } = {}) {
  const query = new URLSearchParams({ limit: String(limit) })
  const data = await request(
    '/api/services/' + encodeURIComponent(serviceId) + '/history?' + query.toString(),
  )
  return Array.isArray(data?.checks) ? data.checks : []
}

export async function createService(service) {
  const data = await request('/api/services', {
    method: 'POST',
    body: JSON.stringify(service),
  })
  return data?.service
}

export async function deleteService(serviceId) {
  const data = await request('/api/services/' + encodeURIComponent(serviceId), {
    method: 'DELETE',
  })
  return data?.deletedId
}
