import { Pipe, PipeTransform } from '@angular/core';
import { timeAgo } from '../core/api.service';

@Pipe({ name: 'timeAgo', standalone: true })
export class TimeAgoPipe implements PipeTransform {
  transform(value: string | null | undefined): string {
    return timeAgo(value ?? null);
  }
}
