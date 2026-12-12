import 'i18next'

// Keys stay loosely typed (string) on purpose: feature modules add their own
// namespaces concurrently and must not break each other's typecheck.
declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'common'
    returnNull: false
  }
}
