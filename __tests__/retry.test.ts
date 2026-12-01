import {HttpClientError} from '@actions/http-client'
import {isRetryable, withRetry} from '../src/retry'

const noWait = async (): Promise<void> => Promise.resolve()

// Returns an action that rejects with `errors` in order, then resolves 'ok'.
const sequence = (...errors: Error[]) => {
  const fn = async (): Promise<string> => {
    fn.calls++
    const err = errors[fn.calls - 1]
    if (err) throw err
    return 'ok'
  }
  fn.calls = 0
  return fn
}

describe('isRetryable', () => {
  test.each([500, 502, 503, 408, 429])('retries HTTP %i', code => {
    expect(isRetryable(new HttpClientError('x', code))).toBe(true)
  })

  test.each([400, 401, 403, 404])('does not retry HTTP %i', code => {
    expect(isRetryable(new HttpClientError('x', code))).toBe(false)
  })

  test('retries network errors', () => {
    expect(isRetryable(new Error('read ECONNRESET'))).toBe(true)
  })
})

describe('withRetry', () => {
  test('returns once a transient failure clears', async () => {
    const action = sequence(new HttpClientError('Service Unavailable', 503))

    await expect(withRetry('test', action, {wait: noWait})).resolves.toBe('ok')
    expect(action.calls).toBe(2)
  })

  test('throws the last error after maxAttempts', async () => {
    const e = new HttpClientError('Service Unavailable', 503)
    const action = sequence(e, e, e, e)

    await expect(withRetry('test', action, {wait: noWait})).rejects.toThrow(
      'Service Unavailable'
    )
    expect(action.calls).toBe(3)
  })

  test('does not retry non-retryable errors', async () => {
    const action = sequence(new HttpClientError('Forbidden', 403))

    await expect(withRetry('test', action, {wait: noWait})).rejects.toThrow(
      'Forbidden'
    )
    expect(action.calls).toBe(1)
  })
})
