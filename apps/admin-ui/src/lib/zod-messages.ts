import { z } from 'zod'
import { tr } from './tr'

// Friendlier messages for admin forms. Client-only (imported by components/admin/form.tsx):
// API responses keep zod's defaults. Return undefined to fall back to the default message.
z.config({
  customError: (issue) => {
    if (issue.code === 'invalid_type') {
      if (issue.input === undefined || issue.input === null || issue.input === '') return tr('Required')
      if (issue.expected === 'int') return tr('Enter a whole number')
      if (issue.expected === 'number') return tr('Enter a number')
    }
    if (issue.code === 'too_small' && issue.origin === 'string' && issue.minimum === 1) return tr('Required')
    if (issue.code === 'too_small' && issue.origin === 'number' && issue.minimum === 0) return tr('Must be 0 or more')
    if (issue.code === 'too_big' && issue.origin === 'string')
      return tr('Must be {maximum} characters or fewer', { maximum: issue.maximum })
    if (issue.code === 'invalid_format' && issue.format === 'email') return tr('Enter a valid email')
    if (issue.code === 'invalid_format' && issue.format === 'url') return tr('Enter a full URL (https://…)')
    return undefined
  },
})
