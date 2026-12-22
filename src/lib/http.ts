// Keeps one abort timer alive for the whole request, body included.
export async function withAbortTimeout<T>(
  ms: number,
  fn: (signal: AbortSignal) => Promise<T>
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await fn(controller.signal);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Reads at most `maxBytes` of the body. If the read fails (a timeout, a dropped connection) after
 * `enoughBytes`, returns what arrived instead of throwing.
 */
export async function readTextCapped(res: Response, maxBytes: number, enoughBytes = Infinity): Promise<string> {
  if (!res.body) return "";
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let received = 0;
  let text = "";
  try {
    while (received < maxBytes) {
      const { done, value } = await reader.read();
      if (done) break;
      const chunk = value.byteLength > maxBytes - received ? value.subarray(0, maxBytes - received) : value;
      received += chunk.byteLength;
      text += decoder.decode(chunk, { stream: true });
    }
    return text + decoder.decode();
  } catch (err) {
    if (received < enoughBytes) throw err;
    return text;
  } finally {
    reader.cancel().catch(() => {});
  }
}
