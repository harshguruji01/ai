export const MAX_AUTOMATIC_CONTINUATIONS = 2;

export function shouldContinueGeneration(finishReason, continuationCount, limit = MAX_AUTOMATIC_CONTINUATIONS) {
  return finishReason === 'length' && continuationCount < limit;
}

export async function consumeSseStream(stream, onEvent) {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  const dispatchLine = (line) => {
    const match = line.trim().match(/^data:\s?(.*)$/);
    if (!match || !match[1] || match[1] === '[DONE]') return;

    try {
      onEvent(JSON.parse(match[1]));
    } catch {
      // Ignore malformed or non-JSON SSE events.
    }
  };

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() || '';
    for (const line of lines) dispatchLine(line);
  }

  buffer += decoder.decode();
  if (buffer.trim()) dispatchLine(buffer);
}