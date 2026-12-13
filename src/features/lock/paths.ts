/** Only same-app paths are accepted as `?next=` (never a URL or a protocol-relative path). */
export function safeNext(value: string | null): string {
  return value && value.startsWith('/') && !value.startsWith('//') && !value.includes('\\') ? value : '/'
}
