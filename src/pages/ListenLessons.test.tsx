import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import ListenLessons from './ListenLessons';

describe('ListenLessons', () => {
  it('prepares pasted lesson text for speech playback', () => {
    render(<ListenLessons />);
    fireEvent.change(screen.getByLabelText('ألصق نص الدرس أو النص المستخرج من الماسح'), { target: { value: 'هذا نص درس تجريبي. يحتوي على جملتين للاستماع.' } });
    fireEvent.click(screen.getByRole('button', { name: 'تجهيز النص للاستماع' }));
    expect(screen.getByText('المقطع 1 من 1')).toBeInTheDocument();
    expect(screen.getAllByText(/هذا نص درس تجريبي/).length).toBeGreaterThan(0);
  });

  it('shows the library-based audio lesson workflow', () => {
    render(<ListenLessons />);
    expect(screen.getByText('الاستماع إلى الدروس')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'اختر كتابًا' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'تجهيز الدرس للاستماع' })).toBeDisabled();
  });
});
