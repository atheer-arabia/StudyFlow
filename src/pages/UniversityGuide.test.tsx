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

  it('converts a literary total out of 2200 to a percentage', () => {
    render(<UniversityGuide />);
    fireEvent.change(screen.getByRole('spinbutton', { name: /المجموع التفاضلي بعد حذف اللغة الأجنبية الأدنى/ }), { target: { value: '1650' } });
    expect(screen.getByText('75.00%')).toBeInTheDocument();
  });

  it('rejects literary totals outside the official 2200-point scale', () => {
    render(<UniversityGuide />);
    fireEvent.change(screen.getByRole('spinbutton', { name: /المجموع التفاضلي بعد حذف اللغة الأجنبية الأدنى/ }), { target: { value: '2201' } });
    expect(screen.getByText('أدخل رقمًا بين 0 و2200.')).toBeInTheDocument();
  });

  it('does not present a partial admissions sample as a complete admissions guide', () => {
    render(<UniversityGuide />);
    expect(screen.getByText('بيانات المفاضلات')).toBeInTheDocument();
    expect(screen.getByText(/لا يعرض هذا الإصدار حدود قبول جزئية/)).toBeInTheDocument();
    expect(screen.queryByText('8 سجلات مدققة')).not.toBeInTheDocument();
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

  it('keeps the specialized college separate from private universities', () => {
    render(<UniversityGuide />);
    fireEvent.click(screen.getByRole('button', { name: 'كليات متخصصة' }));
    expect(screen.getByText('1 نتيجة')).toBeInTheDocument();
    expect(screen.getByText('كلية اللاهوت')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'خاصة' }));
    expect(screen.getByText('38 نتيجة')).toBeInTheDocument();
    expect(screen.queryByText('كلية اللاهوت')).not.toBeInTheDocument();
  });
});
