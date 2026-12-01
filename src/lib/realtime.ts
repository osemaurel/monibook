let sequence = 0;

/**
 * A channel name of its own for each subscription. Two screens listening to the same rows at once (a
 * step and the book panel, for instance) would otherwise share one channel, and the second one would
 * try to add its listener after the first had subscribed, which the client refuses.
 */
export function channelName(topic: string): string {
  sequence += 1;
  return `${topic}#${sequence}`;
}
