import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../db';
import { useChat } from './chatStore';

beforeEach(async () => {
  vi.unstubAllGlobals();
  await db.delete();
  await db.open();
  useChat.setState({
    messages: [],
    extraUsagePending: false,
    extraUsageToken: null,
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


  it('ignores a response from a request that was cleared while in flight', async () => {
    let resolveFetch: (response: Response) => void = () => undefined;
    const fetchMock = vi.fn(() => new Promise<Response>((resolve) => {
      resolveFetch = resolve;
    }));
    vi.stubGlobal('fetch', fetchMock);

    const pending = useChat.getState().send('سؤال قديم');
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));

    useChat.getState().clear();
    resolveFetch(new Response(JSON.stringify({ reply: 'رد قديم لا يجب أن يظهر' }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    }));
    await pending;

    expect(useChat.getState().messages).toEqual([]);
    expect(useChat.getState().loading).toBe(false);
    expect(await db.chatLogs.get('main')).toBeUndefined();
  });

  it('does not restore a saved conversation after the user clears it during loading', async () => {
    let resolveRead: (value: { key: string; messages: { role: 'user' | 'assistant'; content: string }[]; at: number } | undefined) => void = () => undefined;
    const delayedRead = new Promise<{ key: string; messages: { role: 'user' | 'assistant'; content: string }[]; at: number } | undefined>((resolve) => {
      resolveRead = resolve;
    });
    const getSpy = vi.spyOn(db.chatLogs, 'get').mockImplementation(
      () => delayedRead as ReturnType<typeof db.chatLogs.get>,
    );

    const loading = useChat.getState().load();
    useChat.getState().clear();
    resolveRead({
      key: 'main',
      messages: [{ role: 'user', content: 'محادثة قديمة' }],
      at: Date.now(),
    });
    await loading;

    expect(useChat.getState().messages).toEqual([]);
    getSpy.mockRestore();
  });

  it('sends only the server-issued token after explicit extra-usage consent', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ reply: 'تم الرد' }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    }));
    vi.stubGlobal('fetch', fetchMock);
    useChat.setState({
      messages: [{ role: 'user', content: 'أكمل الشرح' }],
      extraUsagePending: true,
      extraUsageToken: 'signed-server-token',
      useProfile: false,
    });

    await useChat.getState().continueWithExtraUsage();

    const body = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body));
    expect(body.extraUsageConsentToken).toBe('signed-server-token');
    expect(body.extraUsageConsent).toBeUndefined();
    expect(useChat.getState().extraUsageToken).toBeNull();
  });

  it('does not start extra usage without a server-issued consent token', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    useChat.setState({
      messages: [{ role: 'user', content: 'أكمل الشرح' }],
      extraUsagePending: true,
      extraUsageToken: null,
    });

    await useChat.getState().continueWithExtraUsage();

    expect(fetchMock).not.toHaveBeenCalled();
    expect(useChat.getState().loading).toBe(false);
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

  
import { buildConversationContext, type ChatMsg } from './chatStore';

describe('Daleel conversation context', () => {
  it('keeps bounded excerpts from older turns outside the latest twelve messages', () => {
    const messages: ChatMsg[] = Array.from({ length: 16 }, (_, index) => ({
      role: index % 2 === 0 ? 'user' as const : 'assistant' as const,
      content: `رسالة ${index}`,
    }));
    const context = buildConversationContext(messages);
    expect(context).toContain('رسالة 0');
    expect(context).toContain('رسالة 3');
    expect(context).not.toContain('رسالة 4');
    expect(context).not.toContain('رسالة 15');
  });

  it('limits older context to 2800 characters', () => {
    const messages: ChatMsg[] = Array.from({ length: 80 }, (_, index) => ({
      role: index % 2 === 0 ? 'user' as const : 'assistant' as const,
      content: 'س'.repeat(1000) + index,
    }));
    expect(buildConversationContext(messages).length).toBeLessThanOrEqual(2800);
  });
});
