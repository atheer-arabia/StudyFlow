import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import ListenLessons from './ListenLessons';

describe('ListenLessons', () => {
  it('shows the library-based audio lesson workflow', () => {
    render(<ListenLessons />);
    expect(screen.getByText('الاستماع إلى الدروس')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'اختر كتابًا' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'تجهيز الدرس للاستماع' })).toBeDisabled();
  });
});
