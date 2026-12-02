import { describe, expect, it } from 'vitest';
import { buildConversationContext, type ChatMsg } from './chatStore';

describe('buildConversationContext', () => {
  it('returns an empty context when all messages fit in the recent window', () => {
    const messages: ChatMsg[] = Array.from({ length: 12 }, (_, index) => ({
      role: index % 2 === 0 ? ('user' as const) : ('assistant' as const),
      content: `رسالة ${index}`,
    }));
    expect(buildConversationContext(messages)).toBe('');
  });

  it('preserves excerpts from older turns while leaving the latest twelve in the message window', () => {
    const messages: ChatMsg[] = Array.from({ length: 16 }, (_, index) => ({
      role: index % 2 === 0 ? ('user' as const) : ('assistant' as const),
      content: `رسالة ${index}`,
    }));
    const context = buildConversationContext(messages);
    expect(context).toContain('رسالة 0');
    expect(context).toContain('رسالة 3');
    expect(context).not.toContain('رسالة 4');
    expect(context).not.toContain('رسالة 15');
  });

  it('bounds the serialized older context', () => {
    const messages: ChatMsg[] = Array.from({ length: 80 }, (_, index) => ({
      role: index % 2 === 0 ? ('user' as const) : ('assistant' as const),
      content: 'س'.repeat(1000) + index,
    }));
    expect(buildConversationContext(messages).length).toBeLessThanOrEqual(2800);
  });
});
