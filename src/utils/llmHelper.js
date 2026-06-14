import Groq from 'groq-sdk';

/**
 * LLM Helper for categorizing customer support messages
 * Using Groq API for AI-powered categorization (multi-tag architecture)
 */

// Initialize Groq client
const groq = new Groq({
  apiKey: import.meta.env.VITE_GROQ_API_KEY,
  dangerouslyAllowBrowser: true // Required for browser-based calls (not recommended for production!)
});

// Valid category values — single source of truth
const VALID_CATEGORIES = [
  "Billing Issue",
  "Technical Problem",
  "Feature Request",
  "General Inquiry",
  "Spam",
  "Unknown"
];

/**
 * Categorize a customer support message using Groq AI.
 * Returns a multi-tag result with a primary_category and zero or more secondary_categories.
 *
 * @param {string} message - The customer support message
 * @returns {Promise<{ primary_category: string, secondary_categories: string[], reasoning: string }>}
 */
export async function categorizeMessage(message) {
  try {
    const systemPrompt = `You are an expert customer support triage assistant. Your job is to analyze a customer message and classify it.

You MUST respond with ONLY a valid JSON object — no markdown, no code fences, no extra text.

Rules:
1. SPAM DETECTION FIRST — Before any other classification, check if the message is unsolicited marketing,
   external vendor outreach, link-building spam, SEO pitches, partnership solicitations, or bulk promotional
   content (e.g., mentions of "SEO", "backlinks", "organic traffic", "webmaster", "maximize your business",
   "digital marketing services", "guest post", "link insertion", "I came across your site").
   If the message matches ANY of these signals:
     - Set primary_category to "Spam"
     - Set secondary_categories to []
     - Set urgency to "Low"
     - Do NOT assign any support categories like Technical Problem or General Inquiry
   CRITICAL FALSE-POSITIVE GUARD: If the message contains transactional context — such as references to an
   existing subscription, active account billing, a product the customer already uses, or a support request
   about their own account — it must NEVER be classified as Spam, even if it contains words like "marketing",
   "team", "campaign", or "promotion". Transactional intent always overrides spam signals.
2. For genuine customer support messages, classify into one primary_category and zero or more secondary_categories.
3. Valid category values (use EXACTLY these strings):
   - "Billing Issue"      → charges, payments, invoices, refunds, subscriptions, credit card errors
   - "Technical Problem"  → bugs, errors, crashes, server issues, login failures, performance problems
   - "Feature Request"    → suggestions, new features, enhancements, improvements
   - "General Inquiry"    → questions, general information, hours, policies, onboarding
   - "Spam"               → unsolicited marketing, vendor pitches, SEO outreach, link spam (NEVER combine with other categories)
   - "Unknown"            → cannot be classified
4. secondary_categories must be an array. Use [] if there is only one intent. NEVER include "Spam" as a secondary category.
5. Do NOT include the primary_category in secondary_categories.
6. CRITICAL — Urgency Rule: The urgency field must reflect the threat level of the PRIMARY category ONLY.
   Do NOT let a mild secondary intent pull the urgency down, and do NOT let a benign secondary intent inflate urgency.
   Example: If primary is "Technical Problem" (server down), urgency is High — even if the customer also mentions a billing question.
7. Urgency must be one of: "High", "Medium", "Low".
   - High: service outages, security issues, data loss, inability to access account, recurring charges
   - Medium: degraded performance, billing confusion, access issues that are not total lockouts
   - Low: feature requests, general questions, positive feedback, spam

Respond with this exact JSON structure:
{
  "primary_category": "<one of the valid categories>",
  "secondary_categories": ["<optional additional categories>"],
  "urgency": "<High | Medium | Low>",
  "reasoning": "<concise explanation of your classification>"
}`;

    const response = await groq.chat.completions.create({
      model: "llama-3.3-70b-versatile",
      messages: [
        {
          role: "system",
          content: systemPrompt
        },
        {
          role: "user",
          content: `Classify this customer support message:\n\n"${message}"`
        }
      ],
      temperature: 0.2, // Lower temperature for more consistent structured output
      response_format: { type: "json_object" }
    });

    const rawContent = response.choices[0].message.content;
    const parsed = JSON.parse(rawContent);

    // Validate and sanitize the parsed response
    const primary_category = VALID_CATEGORIES.includes(parsed.primary_category)
      ? parsed.primary_category
      : "Unknown";

    const secondary_categories = Array.isArray(parsed.secondary_categories)
      ? parsed.secondary_categories.filter(
          (cat) => VALID_CATEGORIES.includes(cat) && cat !== primary_category
        )
      : [];

    const reasoning = typeof parsed.reasoning === "string" ? parsed.reasoning : rawContent;

    // Use LLM-provided urgency if valid, otherwise fall back to rule-based scoring
    const llmUrgency = ["High", "Medium", "Low"].includes(parsed.urgency) ? parsed.urgency : null;

    return {
      primary_category,
      secondary_categories,
      reasoning,
      llmUrgency // pass through so AnalyzePage can decide which urgency to use
    };
  } catch (error) {
    console.warn('Groq API failed, using mock response:', error.message);
    return getMockCategorization(message);
  }
}

/**
 * Mock categorization for when the API is unavailable or rate-limited.
 * IMPORTANT: Always returns the exact same object structure as the live API path
 * so that the frontend destructuring never encounters a null reference.
 *
 * @param {string} message
 * @returns {{ primary_category: string, secondary_categories: string[], reasoning: string, llmUrgency: string|null }}
 */
function getMockCategorization(message) {
  const lowerMessage = message.toLowerCase();

  // --- Spam detection (runs first, short-circuits all other classification) ---
  // Transactional escape hatch: never spam-classify messages with active-account context
  const hasTransactionalContext = () => [
    'my account', 'my subscription', 'my invoice', 'my payment', 'my card',
    'my billing', 'our account', 'our subscription', 'our billing',
    'i am a customer', "i'm a customer", 'i have been using', 'we have been using',
    'update my', 'change my', 'cancel my', 'renew my', 'upgrade my',
    'i need help with my', 'we need help with our'
  ].some(kw => lowerMessage.includes(kw))

  const isSpam = () => !hasTransactionalContext() && [
    'seo', 'search engine optimization', 'backlink', 'back-link', 'back link',
    'organic traffic', 'webmaster', 'maximize your business', 'digital marketing service',
    'guest post', 'link insertion', 'link building', 'rank higher', 'domain authority',
    'i came across your site', 'i found your website', 'partnership opportunity',
    'mutual benefit', 'sponsored content', 'content collaboration', 'buy traffic',
    'increase your visibility', 'boost your rankings', 'marketing outreach'
  ].some(kw => lowerMessage.includes(kw))

  if (isSpam()) {
    return {
      primary_category: 'Spam',
      secondary_categories: [],
      reasoning: 'Message matched spam/marketing keyword signals. Identified as unsolicited outreach or bulk marketing content. No customer response required.',
      llmUrgency: 'Low'
    }
  }

  // --- Intent detection helpers ---
  const isBilling = () =>
    lowerMessage.includes('bill') || lowerMessage.includes('payment') ||
    lowerMessage.includes('charge') || lowerMessage.includes('invoice') ||
    lowerMessage.includes('credit card') || lowerMessage.includes('subscription') ||
    lowerMessage.includes('refund') ||
    (lowerMessage.includes('cancel') && lowerMessage.includes('account'));

  const isTechnical = () =>
    lowerMessage.includes('bug') || lowerMessage.includes('error') ||
    lowerMessage.includes('broken') || lowerMessage.includes('not working') ||
    lowerMessage.includes('crash') || lowerMessage.includes('down') ||
    lowerMessage.includes('server') || lowerMessage.includes('loading') ||
    lowerMessage.includes('slow') || lowerMessage.includes('500') ||
    (lowerMessage.includes('issue') && !lowerMessage.includes('billing issue')) ||
    (lowerMessage.includes('problem') && !lowerMessage.includes('no problem'));

  const isFeature = () =>
    lowerMessage.includes('feature') || lowerMessage.includes('improve') ||
    lowerMessage.includes('suggestion') || lowerMessage.includes('wish') ||
    lowerMessage.includes('enhancement') || lowerMessage.includes('would be great') ||
    lowerMessage.includes('would like to see') ||
    (lowerMessage.includes('add') && (lowerMessage.includes('please') || lowerMessage.includes('could')));

  const isInquiry = () =>
    lowerMessage.includes('how') || lowerMessage.includes('what') ||
    lowerMessage.includes('when') || lowerMessage.includes('where') ||
    lowerMessage.includes('can i') || lowerMessage.includes('is there') ||
    lowerMessage.includes('?');

  // --- Reasoning templates ---
  const reasoningMap = {
    "Billing Issue": "The message contains billing-related terms such as payment, charge, or refund. Classified as a billing concern.",
    "Technical Problem": "The message references technical difficulties, errors, or system issues. Flagged for technical support review.",
    "Feature Request": "The message includes suggestions or requests for new product functionality. Routed to product team.",
    "General Inquiry": "The message poses a general question or requests information. No critical issue detected.",
    "Unknown": "The message could not be matched to a known support category. Manual review recommended."
  };

  // --- Multi-intent detection ---
  const detected = [];
  if (isBilling())   detected.push("Billing Issue");
  if (isTechnical()) detected.push("Technical Problem");
  if (isFeature())   detected.push("Feature Request");
  if (isInquiry() && detected.length === 0) detected.push("General Inquiry");

  if (detected.length === 0) detected.push("General Inquiry");

  const primary_category = detected[0];
  const secondary_categories = detected.slice(1);

  // Urgency based on primary_category only (mirrors the LLM prompt rules)
  let llmUrgency = "Medium";
  if (primary_category === "Technical Problem") {
    llmUrgency = lowerMessage.includes('down') || lowerMessage.includes('500') || lowerMessage.includes('crash') ? "High" : "Medium";
  } else if (primary_category === "Billing Issue") {
    llmUrgency = lowerMessage.includes('charged twice') || lowerMessage.includes('refund') ? "High" : "Medium";
  } else if (primary_category === "Feature Request") {
    llmUrgency = "Low";
  } else if (primary_category === "General Inquiry") {
    llmUrgency = "Low";
  }

  const reasoning = [
    reasoningMap[primary_category],
    secondary_categories.length > 0
      ? `Additionally detected: ${secondary_categories.join(', ')}.`
      : null
  ].filter(Boolean).join(' ');

  return {
    primary_category,
    secondary_categories,
    reasoning,
    llmUrgency
  };
}
