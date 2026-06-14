import { useState, useEffect } from 'react'
import ReactMarkdown from 'react-markdown'
import { categorizeMessage } from '../utils/llmHelper'
import { calculateUrgency } from '../utils/urgencyScorer'
import { getRecommendedActionsForTags } from '../utils/templates'

// Category badge color map
const categoryColors = {
  "Billing Issue":     "bg-amber-100 text-amber-800 border border-amber-300",
  "Technical Problem": "bg-red-100 text-red-800 border border-red-300",
  "Feature Request":   "bg-purple-100 text-purple-800 border border-purple-300",
  "General Inquiry":   "bg-blue-100 text-blue-800 border border-blue-300",
  "Spam":              "bg-slate-100 text-slate-500 border border-slate-300",
  "Unknown":           "bg-gray-100 text-gray-700 border border-gray-300",
}

function CategoryBadge({ category, isPrimary = false }) {
  const colors = categoryColors[category] || categoryColors["Unknown"]
  return (
    <span className={`inline-flex items-center gap-1 text-xs px-3 py-1 rounded-full font-semibold ${colors}`}>
      {isPrimary && <span className="text-xs font-bold opacity-60">PRIMARY</span>}
      {!isPrimary && <span className="text-xs opacity-50">+</span>}
      {category}
    </span>
  )
}

function AnalyzePage() {
  const [message, setMessage] = useState('')
  const [results, setResults] = useState(null)
  const [isLoading, setIsLoading] = useState(false)

  useEffect(() => {
    // Check for example message from home page
    const exampleMessage = localStorage.getItem('exampleMessage')
    if (exampleMessage) {
      setMessage(exampleMessage)
      localStorage.removeItem('exampleMessage')
    }
  }, [])

  const handleAnalyze = async () => {
    if (!message.trim()) {
      alert('Please enter a message to analyze')
      return
    }

    setIsLoading(true)
    setResults(null)

    try {
      // Run categorization (LLM call) — returns multi-tag schema
      const { primary_category, secondary_categories, reasoning, llmUrgency } = await categorizeMessage(message)

      // Urgency: prefer the LLM's own urgency (already scoped to primary_category by the prompt),
      // fall back to rule-based scorer only if the LLM didn't provide one.
      const urgency = llmUrgency || calculateUrgency(message)

      // Get recommended actions for all detected intents
      const recommendedAction = getRecommendedActionsForTags(primary_category, secondary_categories)

      const analysisResult = {
        message,
        primary_category,
        secondary_categories: secondary_categories || [],
        // Keep legacy `category` field for backward compat with existing localStorage data
        category: primary_category,
        urgency,
        recommendedAction,
        reasoning,
        timestamp: new Date().toISOString()
      }

      setResults(analysisResult)

      // Save to history
      const history = JSON.parse(localStorage.getItem('triageHistory') || '[]')
      history.push(analysisResult)
      localStorage.setItem('triageHistory', JSON.stringify(history))
    } catch (error) {
      console.error('Error analyzing message:', error)
      alert('Error analyzing message. Please try again.')
    } finally {
      setIsLoading(false)
    }
  }

  const handleClear = () => {
    setMessage('')
    setResults(null)
  }

  const handleCopyResults = () => {
    const secondaryLine = results.secondary_categories?.length > 0
      ? `Secondary: ${results.secondary_categories.join(', ')}\n`
      : ''
    const text = `Primary Category: ${results.primary_category}\n${secondaryLine}Urgency: ${results.urgency}\nRecommendation: ${results.recommendedAction}\n\nReasoning: ${results.reasoning}`
    navigator.clipboard.writeText(text)
    alert('Results copied to clipboard!')
  }

  return (
    <div className="min-h-screen bg-gray-50 py-8">
      <div className="max-w-4xl mx-auto px-4">
        <div className="bg-white rounded-lg shadow-md p-6 mb-6">
          <h1 className="text-2xl font-bold text-gray-900 mb-2">Analyze Customer Message</h1>
          <p className="text-gray-600 mb-6">
            Paste a customer support message below to automatically categorize and prioritize.
            Multi-intent messages are fully supported.
          </p>

          {/* Input Section */}
          <div className="mb-4">
            <label className="block text-sm font-semibold text-gray-700 mb-2">
              Customer Message
            </label>
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Paste customer message here..."
              className="w-full border border-gray-300 rounded-lg p-3 h-40 focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              disabled={isLoading}
            />
            <div className="text-sm text-gray-500 mt-1">
              {message.length} characters
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex space-x-3">
            <button
              id="analyze-button"
              onClick={handleAnalyze}
              disabled={isLoading}
              className={`flex-1 py-3 rounded-lg font-semibold ${
                isLoading
                  ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
                  : 'bg-blue-600 text-white hover:bg-blue-700'
              }`}
            >
              {isLoading ? (
                <span className="flex items-center justify-center">
                  <svg className="animate-spin h-5 w-5 mr-2" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                  </svg>
                  Analyzing...
                </span>
              ) : (
                'Analyze Message'
              )}
            </button>
            <button
              id="clear-button"
              onClick={handleClear}
              disabled={isLoading}
              className="px-6 py-3 border border-gray-300 rounded-lg font-semibold text-gray-700 hover:bg-gray-50"
            >
              Clear
            </button>
          </div>
        </div>

        {/* Results Section */}
        {results && (
          <div className="bg-white rounded-lg shadow-md p-6">
            <h2 className="text-xl font-bold text-gray-900 mb-4">Analysis Results</h2>

            <div className="space-y-5">
              {/* Categories — primary + secondary */}
              <div>
                <div className="text-sm font-semibold text-gray-600 mb-2">Classification</div>
                <div className="flex flex-wrap gap-2 items-center">
                  <CategoryBadge category={results.primary_category} isPrimary={true} />
                  {results.secondary_categories?.map((cat) => (
                    <CategoryBadge key={cat} category={cat} isPrimary={false} />
                  ))}
                  {(!results.secondary_categories || results.secondary_categories.length === 0) && (
                    <span className="text-xs text-gray-400 italic">Single intent detected</span>
                  )}
                </div>
              </div>

              {/* Urgency */}
              <div>
                <div className="text-sm font-semibold text-gray-600 mb-1">Urgency Level
                  <span className="text-xs font-normal text-gray-400 ml-2">(based on primary category)</span>
                </div>
                <div className={`inline-block px-4 py-2 rounded-lg font-semibold ${
                  results.urgency === 'High'   ? 'bg-red-200 text-red-900' :
                  results.urgency === 'Medium' ? 'bg-yellow-200 text-yellow-900' :
                  'bg-green-200 text-green-900'
                }`}>
                  {results.urgency}
                </div>
              </div>

              {/* Recommended Action */}
              <div>
                <div className="text-sm font-semibold text-gray-600 mb-1">Recommended Action</div>
                <div className="bg-purple-50 border border-purple-200 rounded-lg p-4">
                  {results.recommendedAction.split('\n\n').map((line, i) => (
                    <p key={i} className={`text-gray-800 ${i > 0 ? 'mt-3 pt-3 border-t border-purple-100' : ''}`}>
                      {line}
                    </p>
                  ))}
                </div>
              </div>

              {/* AI Reasoning */}
              <div>
                <div className="text-sm font-semibold text-gray-600 mb-1">AI Reasoning</div>
                <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
                  <div className="prose prose-sm max-w-none text-gray-700">
                    <ReactMarkdown>
                      {results.reasoning}
                    </ReactMarkdown>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-6 pt-4 border-t border-gray-200">
              <button
                id="copy-results-button"
                onClick={handleCopyResults}
                className="bg-gray-100 text-gray-700 px-4 py-2 rounded-lg hover:bg-gray-200 font-semibold"
              >
                📋 Copy Results
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export default AnalyzePage
