// How to reach the person who books an intro: a WhatsApp number or an email,
// typed in one field. Shared by the form, the server and the admin panel.

const EMAIL = /^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/i

export const CONTACT_MAX = 120

/**
 * The contact in its stored form, or null when it is neither. Emails are kept
 * as typed; phones become "+<country><number>". Without a country code only
 * Peruvian mobiles (9 digits starting with 9) are understood.
 */
export function parseContact(raw: string): string | null {
  const text = raw.trim()
  if (text.length > CONTACT_MAX) return null
  if (text.includes("@")) return EMAIL.test(text) ? text : null
  if (!/^(\+|00)?[\d\s().-]+$/.test(text)) return null
  const digits = text.replace(/\D/g, "")
  if (/^9\d{8}$/.test(digits)) return `+51${digits}`
  if (/^519\d{8}$/.test(digits)) return `+${digits}`
  const international = text.startsWith("+")
    ? digits
    : text.startsWith("00")
      ? digits.slice(2)
      : ""
  return /^[1-9]\d{7,14}$/.test(international) ? `+${international}` : null
}

export const isEmail = (contact: string): boolean => contact.includes("@")

/** Link that opens WhatsApp or the mail app with `message` ready to send. */
export function contactHref(
  contact: string,
  subject: string,
  message: string
): string {
  const text = encodeURIComponent(message)
  return isEmail(contact)
    ? `mailto:${encodeURIComponent(contact)}?subject=${encodeURIComponent(subject)}&body=${text}`
    : `https://wa.me/${contact.replace(/\D/g, "")}?text=${text}`
}
