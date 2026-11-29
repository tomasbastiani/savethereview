import { Injectable } from '@angular/core';
import { NativeDateAdapter } from '@angular/material/core';

/** Native adapter that parses and shows dates as dd/mm/aaaa (es-AR). */
@Injectable()
export class ArDateAdapter extends NativeDateAdapter {
  override parse(value: unknown): Date | null {
    if (typeof value === 'string') {
      const m = value.trim().match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/);
      if (m) {
        const year = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
        const date = new Date(year, Number(m[2]) - 1, Number(m[1]));
        return date.getMonth() === Number(m[2]) - 1 ? date : this.invalid();
      }
      return value.trim() ? this.invalid() : null;
    }
    return super.parse(value);
  }

  override format(date: Date, displayFormat: object): string {
    if ((displayFormat as unknown) === 'input' || (displayFormat as Intl.DateTimeFormatOptions).day === 'numeric') {
      const pad = (n: number) => String(n).padStart(2, '0');
      return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`;
    }
    return super.format(date, displayFormat);
  }

  override getFirstDayOfWeek(): number {
    return 1;
  }
}
