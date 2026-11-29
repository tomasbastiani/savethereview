import { Component, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { RouterOutlet } from '@angular/router';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet],
  template: `<p>API: {{ status() }}</p><router-outlet />`,
})
export class AppComponent {
  status = signal('consultando…');
  constructor() {
    inject(HttpClient).get<{ status: string }>('/api/v1/health').subscribe({
      next: (r) => this.status.set(r.status),
      error: () => this.status.set('sin conexión'),
    });
  }
}
