export type AppErrorCode =
  | 'not_logged_in'
  | 'poll_closed'
  | 'photo_limit'
  | 'bad_code'
  | 'bad_amount'
  | 'too_many_pending'
  | 'payment_not_editable'
  | 'charge_not_found'
  | 'network'
  | 'unknown'

export class RepoError extends Error {
  readonly code: AppErrorCode

  constructor(code: AppErrorCode, message: string) {
    super(message)
    this.name = 'RepoError'
    this.code = code
  }
}

export function isRepoError(err: unknown): err is RepoError {
  return err instanceof RepoError
}

export function mapRpcError(err: unknown, fallbackMessage?: string): RepoError {
  if (err instanceof RepoError) return err

  const raw =
    typeof err === 'object' && err !== null && 'message' in err
      ? String((err as { message: unknown }).message)
      : typeof err === 'string'
        ? err
        : ''

  const lower = raw.toLowerCase()

  if (
    lower.includes('not_logged_in') ||
    lower.includes('not_authenticated') ||
    lower.includes('jwt')
  ) {
    return new RepoError(
      'not_logged_in',
      'Enter your 8-character crew code to continue.',
    )
  }

  if (lower.includes('poll_closed')) {
    return new RepoError('poll_closed', 'This poll is already closed.')
  }

  if (lower.includes('photo_limit')) {
    return new RepoError(
      'photo_limit',
      'Photo limit reached (30 photos per guest).',
    )
  }

  if (lower.includes('bad_path')) {
    return new RepoError(
      'not_logged_in',
      'Session folder mismatch. Please re-enter your crew code.',
    )
  }

  if (lower.includes('bad_size')) {
    return new RepoError(
      'unknown',
      'Photo dimensions are invalid (max 4000px).',
    )
  }

  if (
    lower.includes('exceeded the maximum allowed size') ||
    lower.includes('payload too large') ||
    lower.includes('entity too large')
  ) {
    return new RepoError(
      'unknown',
      'Photo exceeds the 2 MB storage limit. Try another shot.',
    )
  }

  if (
    lower.includes('row-level security') ||
    lower.includes('permission denied')
  ) {
    return new RepoError(
      'not_logged_in',
      'Enter your 8-character crew code to continue.',
    )
  }

  if (
    lower.includes('bad_code') ||
    lower.includes('invalid_code') ||
    lower.includes('wrong code')
  ) {
    return new RepoError(
      'bad_code',
      'Code not recognized. Check your invite or ask the organiser.',
    )
  }

  if (lower.includes('charge_not_found_or_not_unpaid')) {
    return new RepoError(
      'unknown',
      'This charge was already marked paid or updated.',
    )
  }

  if (lower.includes('bad_amount')) {
    return new RepoError(
      'bad_amount',
      'Enter an amount between Rs 0.01 and Rs 10,00,000.',
    )
  }

  if (lower.includes('too_many_pending')) {
    return new RepoError(
      'too_many_pending',
      'Too many pending payments right now. Wait for the organiser to confirm or edit an existing one.',
    )
  }

  if (lower.includes('payment_not_editable')) {
    return new RepoError(
      'payment_not_editable',
      'Only pending payments awaiting confirmation can be edited or deleted.',
    )
  }

  if (lower.includes('charge_not_found')) {
    return new RepoError(
      'charge_not_found',
      'That charge could not be found for your account.',
    )
  }

  if (lower.includes('failed to fetch') || lower.includes('network')) {
    return new RepoError(
      'network',
      'Connection hiccup. Check your signal and try again.',
    )
  }

  return new RepoError(
    'unknown',
    fallbackMessage ?? (raw || 'Something went wrong. Please try again.'),
  )
}

export function notifyRepoError(
  err: unknown,
  handlers: {
    showToast: (message: string, tone?: 'error' | 'info' | 'success') => void
    openLoginSheet?: () => void
    fallbackMessage?: string
  },
): void {
  const mapped = mapRpcError(err, handlers.fallbackMessage)
  if (mapped.code === 'not_logged_in' && handlers.openLoginSheet) {
    handlers.showToast(mapped.message, 'info')
    handlers.openLoginSheet()
    return
  }
  handlers.showToast(mapped.message, 'error')
}
