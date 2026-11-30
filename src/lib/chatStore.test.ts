import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../db';
import { useChat } from './chatStore';

beforeEach(async () => {
  await db.delete();
  await db.open();
  useChat.setState({
    messages: [],
    extraUsagePending: false,
    loading: false,
    error: null,
    attachment: null,
  });
});

describe('chat extra-usage consent', () => {
  it('records an explicit cancellation so the next prompt is not paired with an unanswered request', async () => {
    useChat.setState({
      messages: [{ role: 'user', content: 'اشرح لي هذا الدرس' }],
      extraUsagePending: true,
    });

    useChat.getState().cancelExtraUsage();

    const state = useChat.getState();
    expect(state.extraUsagePending).toBe(false);
    expect(state.error).toBeNull();
    expect(state.messages).toHaveLength(2);
    expect(state.messages[1]).toEqual({
      role: 'assistant',
      content: 'تم إلغاء هذا الطلب بناءً على اختيارك؛ لم يُستخدم الرصيد الإضافي. يمكنك إعادة طرح السؤال بعد تجدد الاستخدام المجاني.',
    });

    const saved = await db.chatLogs.get('main');
    expect(saved?.messages).toEqual(state.messages);
  });

  it('does nothing when there is no pending consent request', () => {
    useChat.setState({
      messages: [{ role: 'user', content: 'سؤال عادي' }],
      extraUsagePending: false,
    });

    useChat.getState().cancelExtraUsage();

    expect(useChat.getState().messages).toHaveLength(1);
  });
});
