import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import EducationalScanner from './EducationalScanner';

describe('EducationalScanner', () => {
  it('renders image and PDF scan options', () => {
    render(<EducationalScanner />);
    expect(screen.getByText('الماسح التعليمي الذكي')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /اختيار صورة أو PDF/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /تصوير بالكاميرا/ })).toBeInTheDocument();
  });

  it('provides a file input for supported educational documents', () => {
    render(<EducationalScanner />);
    const input = document.querySelector('input[type="file"]');
    expect(input).toBeInTheDocument();
    expect(input).toHaveAttribute('accept', 'image/*,application/pdf,.pdf');
  });
});
