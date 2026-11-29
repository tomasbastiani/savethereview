import { Component, computed, input } from '@angular/core';

@Component({
  selector: 'app-stars',
  standalone: true,
  template: `<span class="stars" [attr.aria-label]="score() + ' de 5 estrellas'" [title]="score() + ' de 5'">{{ text() }}</span>`,
})
export class StarsComponent {
  score = input.required<number>();
  text = computed(() => '★'.repeat(this.score()) + '☆'.repeat(Math.max(0, 5 - this.score())));
}
