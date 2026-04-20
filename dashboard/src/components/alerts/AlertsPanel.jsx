import React, { useEffect, useMemo, useState } from 'react'
import api from '../../services/api'

const severities = ['critical', 'warning']

const severityStyle = {
  critical: 'bg-red-100 text-red-700',
  warning: 'bg-orange-100 text-orange-700',
  safe: 'bg-green-100 text-green-700',
}

export default function AlertsPanel() {
  const [alerts, setAlerts] = useState([])
  const [filters, setFilters] = useState(new Set(['critical', 'warning']))
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const fetchAlerts = async () => {
      try {
        setLoading(true)
        const data = await api.getAlerts(50, 0)
        setAlerts(Array.isArray(data) ? data : [])
      } catch (error) {
        console.error('Failed to fetch alerts:', error)
        setAlerts([])
      } finally {
        setLoading(false)
      }
    }

    fetchAlerts()
    const interval = setInterval(fetchAlerts, 10000)
    return () => clearInterval(interval)
  }, [])

  const filtered = useMemo(() => {
    return alerts.filter(a => filters.has(a.severity))
  }, [alerts, filters])

  const toggleSeverity = (s) => {
    setFilters(prev => {
      const next = new Set(prev)
      if (next.has(s)) next.delete(s)
      else next.add(s)
      return next
    })
  }

  const formatDate = (alert) => {
    const raw = alert.timestamp || alert.time
    if (!raw) return 'N/A'
    const d = new Date(raw)
    return isNaN(d) ? 'N/A' : d.toLocaleString()
  }

  const criticalCount = alerts.filter(a => a.severity === 'critical').length
  const warningCount = alerts.filter(a => a.severity === 'warning').length

  return (
    <div className="bg-white dark:bg-slate-800 rounded-lg p-4 shadow-sm border border-gray-100 dark:border-slate-700 h-full flex flex-col">
      
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-semibold text-gray-900 dark:text-white text-lg">
          Alerts
          <span className="ml-2 text-sm font-normal text-gray-400">
            ({filtered.length} shown)
          </span>
        </h3>
      </div>

      {/* Summary badges */}
      <div className="flex gap-3 mb-4">
        <div className="flex items-center gap-1 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
          <span className="text-red-600 font-bold text-lg">{criticalCount}</span>
          <span className="text-red-500 text-xs">Critical</span>
        </div>
        <div className="flex items-center gap-1 bg-orange-50 border border-orange-200 rounded-lg px-3 py-2">
          <span className="text-orange-600 font-bold text-lg">{warningCount}</span>
          <span className="text-orange-500 text-xs">Warning</span>
        </div>
      </div>

      {/* Filter buttons */}
      <div className="flex items-center gap-2 mb-4">
        <span className="text-xs text-gray-500">Filter:</span>
        {['critical', 'warning'].map(s => (
          <button
            key={s}
            onClick={() => toggleSeverity(s)}
            className={`px-3 py-1 rounded-full text-xs font-semibold border transition-all
              ${s === 'critical'
                ? filters.has(s)
                  ? 'bg-red-100 border-red-300 text-red-700'
                  : 'bg-transparent border-red-200 text-red-300'
                : filters.has(s)
                  ? 'bg-orange-100 border-orange-300 text-orange-700'
                  : 'bg-transparent border-orange-200 text-orange-300'
              }`}
          >
            {s === 'critical' ? 'Critical' : 'Warning'}
          </button>
        ))}
      </div>

      {/* Loading state */}
      {loading && (
        <p className="text-sm text-gray-400 text-center py-8">Loading alerts...</p>
      )}

      {/* Alert list */}
      <div className="flex-1 overflow-auto">
        {!loading && filtered.length === 0 && (
          <div className="text-center py-8">
            <p className="text-gray-400 text-sm">No alerts found</p>
            <p className="text-gray-300 text-xs mt-1">Try adjusting the filters above</p>
          </div>
        )}

        <ul className="space-y-2">
          {filtered.map(a => (
            <li
              key={a.id}
              className={`p-3 rounded-lg border cursor-pointer transition-colors
                ${a.severity === 'critical'
                  ? 'border-red-200 bg-red-50 hover:bg-red-100 dark:bg-red-900/10 dark:border-red-800'
                  : 'border-orange-200 bg-orange-50 hover:bg-orange-100 dark:bg-orange-900/10 dark:border-orange-800'
                }`}
            >
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <span className={`px-2 py-0.5 rounded text-xs font-bold ${severityStyle[a.severity] || 'bg-gray-100 text-gray-700'}`}>
                      {a.severity === 'critical' ? '🔴 CRITICAL' : '🟠 WARNING'}
                    </span>
                    <strong className="text-sm text-gray-800 dark:text-white">
                      {a.boat_name || a.boat_id}
                    </strong>
                  </div>
                  <p className="text-xs text-gray-600 dark:text-gray-300 leading-relaxed">
                    {a.message}
                  </p>
                  <p className="text-xs text-gray-400 mt-1">
                    Hazard probability: {a.hazard_prob ? (a.hazard_prob * 100).toFixed(1) + '%' : 'N/A'}
                  </p>
                </div>
                <div className="text-xs text-gray-400 whitespace-nowrap ml-3 text-right">
                  {formatDate(a)}
                </div>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}