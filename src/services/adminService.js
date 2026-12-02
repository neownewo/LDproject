async function request(url, options = {}) {
  const response = await fetch(url, {
    credentials: 'same-origin',
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    const error = new Error(data.error || `Request failed: ${response.status}`)
    error.status = response.status
    throw error
  }
  return data
}

export function getAdminSession() {
  return request('/api/neiwneiw/session')
}

export function loginAdmin(password) {
  return request('/api/neiwneiw/login', {
    method: 'POST',
    body: JSON.stringify({ password }),
  })
}

export function logoutAdmin() {
  return request('/api/neiwneiw/logout', { method: 'POST', body: '{}' })
}

export function fetchAdminGachaPools() {
  return request('/api/neiwneiw/gacha')
}

export function createAdminGachaPool(payload) {
  return request('/api/neiwneiw/gacha', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function updateAdminGachaPool(id, payload) {
  return request(`/api/neiwneiw/gacha?id=${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
}

export function deleteAdminGachaPool(id) {
  return request(`/api/neiwneiw/gacha?id=${encodeURIComponent(id)}`, {
    method: 'DELETE',
    body: '{}',
  })
}

export function uploadAdminImage(payload) {
  return request('/api/neiwneiw/upload', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}


export function fetchAdminRecordAnalytics() {
  return request('/api/neiwneiw/records')
}

export function fetchAdminLuckMessages() { return request('/api/neiwneiw/luck-messages') }
export function createAdminLuckMessage(payload) { return request('/api/neiwneiw/luck-messages', { method: 'POST', body: JSON.stringify(payload) }) }
export function updateAdminLuckMessage(id, payload) { return request(`/api/neiwneiw/luck-messages?id=${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(payload) }) }
export function deleteAdminLuckMessage(id) { return request(`/api/neiwneiw/luck-messages?id=${encodeURIComponent(id)}`, { method: 'DELETE', body: '{}' }) }

export function adminContent(kind, method='GET', payload=null, id=null) {
  return request(`/api/neiwneiw/${encodeURIComponent(kind)}${id ? '?id='+encodeURIComponent(id) : ''}`, {method,...(payload ? {body:JSON.stringify(payload)} : {})})
}
