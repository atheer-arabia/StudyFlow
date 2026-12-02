import { describe, expect, it } from 'vitest';
import { renderFormulaSafely } from './textbookMath';

describe('renderFormulaSafely', () => {
  it('renders valid display math with KaTeX markup and MathML', () => {
    const result = renderFormulaSafely('\\frac{a}{b} = x^2');

    expect(result.error).toBe(false);
    if (!result.html) throw new Error('Expected rendered KaTeX markup');
    expect(result.html).toContain('katex');
    expect(result.html).toContain('<math');
  });

  it('returns a safe fallback state for malformed LaTeX', () => {
    const result = renderFormulaSafely('\\frac{a}{');

    expect(result).toEqual({ html: null, error: true });
  });

  it('does not attempt to render empty formula content', () => {
    expect(renderFormulaSafely('   ')).toEqual({ html: null, error: true });
  });
});
