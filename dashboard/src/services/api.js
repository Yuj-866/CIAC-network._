// src/services/api.js
import mockFeed from './mockFeed'

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000'

class ApiService {
  constructor() {
    this.baseURL = API_BASE_URL
    this.token = localStorage.getItem('token')
  }

  getHeaders() {
    const headers = { 'Content-Type': 'application/json' }
    if (this.token) headers['Authorization'] = `Bearer ${this.token}`
    return headers
  }

  setToken(token) {
    this.token = token
    if (token) localStorage.setItem('token', token)
    else localStorage.removeItem('token')
  }

  async request(endpoint, options = {}) {
    const url = `${this.baseURL}${endpoint}`
    try {
      const response = await fetch(url, {
        headers: this.getHeaders(),
        ...options
      })
      if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`)
      return await response.json()
    } catch (error) {
      console.error(`API request failed: ${endpoint}`, error)
      return null
    }
  }

  async login(username, password) {
    try {
      const response = await this.request('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password })
      })
      if (response && response.token) this.setToken(response.token)
      return response
    } catch {
      // mock login fallback
      return { token: 'mock-token', user: { username, role: 'operator' } }
    }
  }

  async getCurrentUser() {
    const res = await this.request('/auth/me')
    return res || { username: 'demo', role: 'operator' }
  }

  async getBoats() {
    const res = await this.request('/boats')
    return res || []
  }

  async getAlerts(limit = 50, offset = 0) {
    const res = await this.request(`/alerts?limit=${limit}&offset=${offset}`)
    if (res && Array.isArray(res)) return res
    return []
  }

  async acknowledgeAlert(alertId, notes = null, ackType = 'manual') {
    return await this.request('/acknowledge', {
      method: 'POST',
      body: JSON.stringify({ alert_id: alertId, notes, ack_type: ackType })
    })
  }

  connectWebSocket(onMessage) {
    const base = this.baseURL || 'http://localhost:8000'
    let wsUrl
    try {
      const parsed = new URL(base)
      wsUrl = (parsed.protocol === 'https:' ? 'wss:' : 'ws:') + '//' + parsed.host + '/ws/boats'
    } catch (e) {
      wsUrl = base.replace(/^http/, 'ws') + '/ws/boats'
    }

    try {
      const ws = new WebSocket(wsUrl)
      ws.onopen = () => console.info('WebSocket connected:', wsUrl)
      ws.onmessage = (ev) => {
        try {
          const data = typeof ev.data === 'string' ? JSON.parse(ev.data) : ev.data
          onMessage(data)
        } catch (err) {
          console.error('Failed to parse WS message', err)
        }
      }
      ws.onerror = (ev) => console.warn('WebSocket error', ev)
      ws.onclose = () => console.info('WebSocket closed')
      return ws
    } catch (e) {
      console.warn('WebSocket not available', e)
      return null
    }
  }
}

const apiInstance = new ApiService()
export default apiInstance