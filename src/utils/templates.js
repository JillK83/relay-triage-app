/**
 * Recommendation Templates - Maps categories to recommended actions (multi-tag architecture)
 */

const actionTemplates = {
  "Billing Issue":      "Direct the customer to the billing portal to review charges. If a duplicate charge is confirmed, initiate a refund and escalate to the billing team.",
  "Technical Problem":  "Ask the customer to clear their cache and retry. If the issue persists, collect browser/device details and escalate to engineering with a support ticket.",
  "General Inquiry":    "Respond with a link to the FAQ or knowledge base. If the question is not answered there, route to the frontline support queue.",
  "Feature Request":    "Thank the customer for the feedback and log the request in the product backlog. Share the public roadmap if available.",
  "Spam":               "Automated triage labeled this message as bulk marketing. No customer response required. Archive if verified.",
  "Unknown":            "Route to a human agent for manual review and classification."
};

/**
 * Get the recommended action for a single category.
 *
 * @param {string} category - The message category
 * @returns {string} - Recommended next step
 */
export function getRecommendedAction(category) {
  return actionTemplates[category] || "No recommendation available. Please route to a human agent.";
}

/**
 * Get combined recommended actions for a primary + secondary category set.
 * Primary action is listed first; secondary actions are appended as additional steps.
 *
 * @param {string} primaryCategory - The primary message category
 * @param {string[]} secondaryCategories - Additional detected categories
 * @returns {string} - Combined recommended next steps
 */
export function getRecommendedActionsForTags(primaryCategory, secondaryCategories = []) {
  // Spam short-circuit: never surface secondary category actions for a spam message.
  // Return only the low-friction archiving note and nothing else.
  if (primaryCategory === 'Spam') {
    return getRecommendedAction('Spam')
  }

  const primaryAction = getRecommendedAction(primaryCategory)

  if (!secondaryCategories || secondaryCategories.length === 0) {
    return primaryAction
  }

  const secondaryActions = secondaryCategories
    .filter((cat) => cat !== primaryCategory && actionTemplates[cat])
    .map((cat) => `Additionally (${cat}): ${actionTemplates[cat]}`)

  return [primaryAction, ...secondaryActions].join('\n\n')
}

/**
 * Get all available category keys.
 *
 * @returns {string[]} - List of categories
 */
export function getAvailableCategories() {
  return Object.keys(actionTemplates);
}

/**
 * Determines if a message should be escalated.
 * Escalates if primary category is a high-severity type or urgency is High.
 *
 * @param {string} primaryCategory - The primary message category
 * @param {string} urgency - The urgency level
 * @param {string} message - The original message
 * @returns {boolean} - Whether to escalate
 */
export function shouldEscalate(primaryCategory, urgency, message) {
  if (primaryCategory === 'Spam') return false
  if (urgency === 'High') return true
  if (primaryCategory === 'Technical Problem' || primaryCategory === 'Billing Issue') return true
  return message.length > 100
}
