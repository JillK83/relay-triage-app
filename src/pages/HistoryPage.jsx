import { useState, useEffect } from 'react'
import ReactMarkdown from 'react-markdown'

// Backward-compat helper: normalize a history item to the multi-tag schema
function normalizeItem(item) {
  return {
    ...item,
    primary_category: item.primary_category || item.category || 'Unknown',
    secondary_categories: Array.isArray(item.secondary_categories) ? item.secondary_categories : [],
  }
}

// Category badge color map
const categoryColors = {
  "Billing Issue":     "bg-amber-100 text-amber-800",
  "Technical Problem": "bg-red-100 text-red-800",
  "Feature Request":   "bg-purple-100 text-purple-800",
  "General Inquiry":   "bg-blue-100 text-blue-800",
  "Spam":              "bg-slate-100 text-slate-500",
  "Unknown":           "bg-gray-100 text-gray-600",
}

function CategoryBadge({ category, isPrimary = false }) {
  const colors = categoryColors[category] || categoryColors["Unknown"]
  return (
    <span className={`inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-full font-semibold ${colors}`}>
      {isPrimary && <span className="opacity-50 text-[10px] font-bold uppercase tracking-wide">Primary</span>}
      {!isPrimary && <span className="opacity-40">+</span>}
      {category}
    </span>
  )
}

function HistoryPage() {
  const [history, setHistory] = useState([])
  const [filter, setFilter] = useState('all')
  const [expandedIndex, setExpandedIndex] = useState(null)

  useEffect(() => {
    loadHistory()
  }, [])

  const loadHistory = () => {
    const savedHistory = JSON.parse(localStorage.getItem('triageHistory') || '[]')
    // Normalize all items to multi-tag schema on load
    setHistory(savedHistory.map(normalizeItem))
  }

  const clearHistory = () => {
    if (window.confirm('Are you sure you want to clear all history?')) {
      localStorage.setItem('triageHistory', '[]')
      setHistory([])
    }
  }

  const sortedHistory = [...history].sort((a, b) =>
    a.message.localeCompare(b.message)
  )

  // Filter check: show item if it matches active filter in either primary OR secondary
  const filteredHistory = filter === 'all'
    ? sortedHistory
    : sortedHistory.filter(item =>
        item.primary_category === filter ||
        item.secondary_categories.includes(filter)
      )

  // Collect unique categories across all items (both primary and secondary)
  const allCategories = [
    ...new Set(
      history.flatMap(item => [item.primary_category, ...item.secondary_categories])
    )
  ].filter(Boolean)

  // Count items matching each category (primary OR secondary)
  const categoryCount = (cat) =>
    history.filter(item =>
      item.primary_category === cat || item.secondary_categories.includes(cat)
    ).length

  return (
    <div className="min-h-screen bg-gray-50 py-8">
      <div className="max-w-6xl mx-auto px-4">
        <div className="bg-white rounded-lg shadow-md p-6 mb-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">Analysis History</h1>
              <p className="text-gray-600">View and manage past message analyses</p>
            </div>
            {history.length > 0 && (
              <button
                id="clear-history-button"
                onClick={clearHistory}
                className="bg-red-500 text-white px-4 py-2 rounded-lg hover:bg-red-600 font-semibold"
              >
                Clear All
              </button>
            )}
          </div>

          {/* Filter Buttons */}
          {history.length > 0 && (
            <div className="flex flex-wrap gap-2 mb-6">
              <button
                id="filter-all"
                onClick={() => setFilter('all')}
                className={`px-4 py-2 rounded-lg font-semibold ${
                  filter === 'all'
                    ? 'bg-blue-600 text-white'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                All ({history.length})
              </button>
              {allCategories.map(category => (
                <button
                  key={category}
                  id={`filter-${category.toLowerCase().replace(/\s+/g, '-')}`}
                  onClick={() => setFilter(category)}
                  className={`px-4 py-2 rounded-lg font-semibold ${
                    filter === category
                      ? 'bg-blue-600 text-white'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  }`}
                >
                  {category} ({categoryCount(category)})
                </button>
              ))}
            </div>
          )}
        </div>

        {/* History List */}
        {filteredHistory.length === 0 && (
          <div className="bg-white rounded-lg shadow-md p-12 text-center">
            <div className="text-5xl mb-4">📭</div>
            <div className="text-xl text-gray-600 mb-2">No history yet</div>
            <p className="text-gray-500 mb-6">
              Analyzed messages will appear here
            </p>
            <a
              href="/analyze"
              className="inline-block bg-blue-600 text-white px-6 py-3 rounded-lg hover:bg-blue-700 font-semibold"
            >
              Analyze a Message
            </a>
          </div>
        )}

        <div className="space-y-4">
          {filteredHistory.map((item, index) => (
            <div
              key={index}
              className="bg-white rounded-lg shadow-md overflow-hidden"
            >
              <div
                className="p-4 cursor-pointer hover:bg-gray-50"
                onClick={() => setExpandedIndex(expandedIndex === index ? null : index)}
              >
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="text-sm text-gray-500 mb-1">
                      {new Date(item.timestamp).toLocaleString()}
                    </div>
                    <div className="text-gray-800 font-medium mb-2">
                      &quot;{item.message.substring(0, 100)}{item.message.length > 100 ? '...' : ''}&quot;
                    </div>
                    {/* Category badges: primary + secondary */}
                    <div className="flex flex-wrap items-center gap-2">
                      <CategoryBadge category={item.primary_category} isPrimary={true} />
                      {item.secondary_categories.map(cat => (
                        <CategoryBadge key={cat} category={cat} isPrimary={false} />
                      ))}
                      <span className={`text-xs px-3 py-1 rounded-full font-semibold ${
                        item.urgency === 'High'   ? 'bg-red-200 text-red-900' :
                        item.urgency === 'Medium' ? 'bg-yellow-200 text-yellow-900' :
                        'bg-green-200 text-green-900'
                      }`}>
                        {item.urgency} Urgency
                      </span>
                    </div>
                  </div>
                  <div className="text-gray-400 ml-4">
                    {expandedIndex === index ? '▲' : '▼'}
                  </div>
                </div>
              </div>

              {expandedIndex === index && (
                <div className="border-t border-gray-200 p-4 bg-gray-50">
                  <div className="space-y-3">
                    <div>
                      <div className="text-xs font-semibold text-gray-600 mb-1">Full Message</div>
                      <div className="text-sm text-gray-800 bg-white p-3 rounded border border-gray-200">
                        {item.message}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs font-semibold text-gray-600 mb-1">Recommended Action</div>
                      <div className="text-sm text-gray-800 bg-purple-50 p-3 rounded border border-purple-200 whitespace-pre-line">
                        {item.recommendedAction}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs font-semibold text-gray-600 mb-1">AI Reasoning</div>
                      <div className="bg-white p-3 rounded border border-gray-200">
                        <div className="prose prose-sm max-w-none text-gray-700">
                          <ReactMarkdown>
                            {item.reasoning}
                          </ReactMarkdown>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

export default HistoryPage
