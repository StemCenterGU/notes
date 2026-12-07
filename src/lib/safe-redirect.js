// Post-login destinations arrive in the URL (?redirect=, ?next=), so anyone can
// craft them. Only same-site paths are allowed: "/x" yes; "//evil.com",
// "/\evil.com" and "@evil.com" (which turns "https://app@evil.com" into a
// different host) no.
export function safeRedirectPath(value, fallback = '/dashboard') {
  if (typeof value !== 'string') return fallback
  if (!value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return fallback
  return value
}
