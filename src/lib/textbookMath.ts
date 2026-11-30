import * as katex from 'katex';

export type FormulaRenderResult =
  | { html: string; error: false }
  | { html: null; error: true };

export function renderFormulaSafely(source: string): FormulaRenderResult {
  if (!source.trim()) return { html: null, error: true };

  try {
    return {
      html: katex.renderToString(source, {
        displayMode: true,
        throwOnError: true,
        strict: 'ignore',
        output: 'htmlAndMathml',
      }),
      error: false,
    };
  } catch {
    // Invalid source must never interrupt rendering of the surrounding textbook page.
    return { html: null, error: true };
  }
}
