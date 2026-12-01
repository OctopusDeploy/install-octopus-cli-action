import {info} from '@actions/core'
import {HttpClientError} from '@actions/http-client'

const sleep = async (ms: number): Promise<void> =>
  new Promise(resolve => setTimeout(resolve, ms))

// Mirrors @actions/tool-cache's downloadTool policy: retry server errors,
// timeouts, rate limits and network failures; fail fast on other 4xx.
export const isRetryable = (err: unknown): boolean => {
  if (err instanceof HttpClientError) {
    const code = err.statusCode
    return code >= 500 || code === 408 || code === 429
  }
  return true
}

export async function withRetry<T>(
  description: string,
  action: () => Promise<T>,
  {
    maxAttempts = 3,
    minSeconds = 10,
    maxSeconds = 20,
    wait = sleep
  }: {
    maxAttempts?: number
    minSeconds?: number
    maxSeconds?: number
    wait?: (ms: number) => Promise<void>
  } = {}
): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await action()
    } catch (err: unknown) {
      if (attempt >= maxAttempts || !isRetryable(err)) throw err
      const message = err instanceof Error ? err.message : String(err)
      const seconds =
        Math.floor(Math.random() * (maxSeconds - minSeconds + 1)) + minSeconds
      info(
        `${description} failed (attempt ${attempt} of ${maxAttempts}): ${message}`
      )
      info(`Waiting ${seconds} seconds before trying again`)
      await wait(seconds * 1000)
    }
  }
}
