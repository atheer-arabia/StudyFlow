import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import UniversityGuide from './UniversityGuide';

describe('UniversityGuide', () => {
  it('shows the historical institution directory and its verification warning', () => {
    render(<UniversityGuide />);
    expect(screen.getByText('المرشد الجامعي السوري')).toBeInTheDocument();
    expect(screen.getByText('59 نتيجة')).toBeInTheDocument();
    expect(screen.getByText(/11 شباط 2025/)).toBeInTheDocument();
  });

  it('filters institutions by name', () => {
    render(<UniversityGuide />);
    fireEvent.change(screen.getByRole('textbox', { name: 'البحث في الجامعات والمعاهد' }), { target: { value: 'جامعة إدلب' } });
    expect(screen.getByText('جامعة إدلب')).toBeInTheDocument();
    expect(screen.getByText('1 نتيجة')).toBeInTheDocument();
  });

  it('filters by institution type', () => {
    render(<UniversityGuide />);
    fireEvent.click(screen.getByRole('button', { name: 'حكومية' }));
    expect(screen.getByText('11 نتيجة')).toBeInTheDocument();
    expect(screen.queryByText('جامعة إيبلا الخاصة')).not.toBeInTheDocument();
  });
});
