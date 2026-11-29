import { TestBed } from '@angular/core/testing';
import { formatMinutes, isoDate, timeAgo, toParams } from './api.service';
import { headlineText } from './dashboard.service';
import { ArDateAdapter } from '../shared/date-adapter';

describe('helpers', () => {
  it('timeAgo formats in Spanish', () => {
    const now = new Date('2026-11-29T12:00:00');
    expect(timeAgo(new Date('2026-11-29T11:35:00'), now)).toBe('hace 25 min');
    expect(timeAgo(new Date('2026-11-29T09:00:00'), now)).toBe('hace 3 h');
    expect(timeAgo(new Date('2026-11-28T12:00:00'), now)).toBe('hace 1 día');
    expect(timeAgo(new Date('2026-11-29T11:59:50'), now)).toBe('recién');
    expect(timeAgo(null, now)).toBe('');
  });

  it('formatMinutes', () => {
    expect(formatMinutes(null)).toBe('—');
    expect(formatMinutes(45)).toBe('45 min');
    expect(formatMinutes(190)).toBe('3 h 10 min');
    expect(formatMinutes(120)).toBe('2 h');
  });

  it('toParams skips empty values', () => {
    const p = toParams({ a: 1, b: null, c: '', d: undefined, e: 'x' });
    expect(p.keys()).toEqual(['a', 'e']);
  });

  it('isoDate uses local date', () => {
    expect(isoDate(new Date(2026, 0, 5))).toBe('2026-01-05');
  });

  it('headlineText matches the panel sentence', () => {
    expect(headlineText({ label: 'Este mes', detected: 40, recovered: 31 })).toBe(
      'Este mes: 40 clientes insatisfechos detectados, 31 recuperados.',
    );
    expect(headlineText({ label: 'Este mes', detected: 1, recovered: 1 })).toBe(
      'Este mes: 1 cliente insatisfecho detectado, 1 recuperado.',
    );
  });

  it('date adapter parses dd/mm/aaaa', () => {
    const adapter = TestBed.runInInjectionContext(() => new ArDateAdapter('es-AR'));
    const d = adapter.parse('05/01/2026')!;
    expect(d.getDate()).toBe(5);
    expect(d.getMonth()).toBe(0);
    expect(adapter.isValid(adapter.parse('31/02/2026')!)).toBeFalse();
    expect(adapter.format(new Date(2026, 10, 29), { year: 'numeric', month: 'numeric', day: 'numeric' })).toBe('29/11/2026');
  });
});
