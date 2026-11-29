import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import TextbookFormula from './TextbookFormula';

describe('TextbookFormula responsive and directional layout', () => {
  it('keeps long display equations inside a dedicated LTR scroll region', () => {
    const longExpression = String.raw`\\sum_{k=1}^{n} \\frac{a_k + b_k}{\\sqrt{k^2 + 1}} = \\prod_{j=1}^{m} \\left(1 + \\frac{x_j}{j}\\right)`;
    const { container } = render(<TextbookFormula latex={longExpression} caption="معادلة طويلة" />);

    const viewport = screen.getByRole('region', { name: 'منطقة تمرير المعادلة' });
    expect(viewport).toHaveAttribute('dir', 'ltr');
    expect(viewport).toHaveClass('textbook-formula-scroll');
    expect(container.querySelector('.textbook-formula-content .katex-display')).not.toBeNull();
    expect(container.querySelector('.textbook-formula-content math')).not.toBeNull();
    expect(screen.getByText('معادلة طويلة').closest('figcaption')).toHaveAttribute('dir', 'rtl');
  });

  it('renders fractions and roots as MathML without changing their LTR order', () => {
    const { container } = render(<TextbookFormula latex={String.raw`\\frac{\\sqrt{x+1}}{\\sqrt[3]{y-2}}\\ne 0`} />);
    expect(container.querySelector('math mfrac')).not.toBeNull();
    expect(container.querySelector('math msqrt')).not.toBeNull();
    expect(container.querySelector('.textbook-formula-content')).toHaveAttribute('dir', 'ltr');
  });

  it('renders matrices within the same isolated formula viewport', () => {
    const { container } = render(<TextbookFormula latex={String.raw`\\begin{bmatrix}a&b\\\\c&d\\end{bmatrix}`} />);
    expect(screen.getByRole('region', { name: 'منطقة تمرير المعادلة' })).toBeInTheDocument();
    expect(container.querySelector('math mtable')).not.toBeNull();
  });

  it('keeps the Arabic fallback readable when LaTeX is malformed', () => {
    render(<TextbookFormula latex={String.raw`\\frac{a}{`} caption="تنبيه" />);
    expect(screen.getByRole('alert')).toHaveTextContent('تعذر تنسيق هذه المعادلة');
    expect(screen.getByText('تنبيه').closest('figcaption')).toHaveAttribute('dir', 'rtl');
  });
});
