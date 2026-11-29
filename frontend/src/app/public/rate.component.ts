import { Component, OnInit, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatChipsModule } from '@angular/material/chips';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { PublicService } from '../core/public.service';
import { PublicBranch, PublicRatingResponse } from '../core/models';
import { firstValidationError } from '../core/interceptors';

type ViewState = 'loading' | 'inactive' | 'load-error' | 'form' | 'done';

/**
 * Public rating page (QR). Mobile-first, no login.
 *
 * No review gating: the optional fields and the final screen are the same
 * for every score. Nothing here changes based on the number of stars.
 */
@Component({
  selector: 'app-rate',
  standalone: true,
  imports: [
    FormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatCheckboxModule,
    MatChipsModule,
    MatIconModule,
    MatProgressSpinnerModule,
  ],
  template: `
    <main class="rate">
      @switch (state()) {
        @case ('loading') {
          <div class="center"><mat-spinner diameter="40" /></div>
        }
        @case ('inactive') {
          <div class="center message">
            <mat-icon>qr_code_2</mat-icon>
            <h1>Este código ya no está activo</h1>
            <p class="muted">Pedile al personal del local un código actualizado.</p>
          </div>
        }
        @case ('load-error') {
          <div class="center message">
            <mat-icon>wifi_off</mat-icon>
            <h1>No pudimos cargar la página</h1>
            <p class="muted">Revisá tu conexión e intentá de nuevo.</p>
            <button mat-flat-button color="primary" (click)="load()">Reintentar</button>
          </div>
        }
        @case ('done') {
          <div class="center message done">
            <mat-icon class="ok">favorite</mat-icon>
            <h1>{{ result()?.message }}</h1>
            @if (result()?.google_review_url; as url) {
              <p class="muted">Si querés, también podés contar tu experiencia en Google.</p>
              <a mat-stroked-button color="primary" [href]="url" target="_blank" rel="noopener noreferrer">
                Contar mi experiencia en Google
              </a>
            }
          </div>
        }
        @case ('form') {
          <header>
            <div class="company">{{ info()?.company?.name }}</div>
            <div class="branch">{{ info()?.branch?.name }}</div>
          </header>

          <form (ngSubmit)="submit()" novalidate>
            <h1 id="score-label">¿Cómo fue tu experiencia?</h1>
            <div class="stars" role="radiogroup" aria-labelledby="score-label">
              @for (n of [1, 2, 3, 4, 5]; track n) {
                <button
                  type="button"
                  class="star"
                  role="radio"
                  [attr.aria-checked]="score() === n"
                  [attr.aria-label]="n + (n === 1 ? ' estrella' : ' estrellas')"
                  [class.on]="n <= (hover() || score())"
                  (click)="score.set(n)"
                  (mouseenter)="hover.set(n)"
                  (mouseleave)="hover.set(0)"
                >
                  <mat-icon>{{ n <= (hover() || score()) ? 'star' : 'star_border' }}</mat-icon>
                </button>
              }
            </div>

            @if (score() > 0) {
              <section class="optional">
                @if (info()?.reasons?.length) {
                  <h2>¿Querés contarnos algo en particular? <span class="muted">(opcional)</span></h2>
                  <mat-chip-listbox aria-label="Motivo" [(ngModel)]="reasonId" name="reason">
                    @for (r of info()?.reasons; track r.id) {
                      <mat-chip-option [value]="r.id">{{ r.label }}</mat-chip-option>
                    }
                  </mat-chip-listbox>
                }

                <mat-form-field appearance="outline" class="full">
                  <mat-label>Comentario (opcional)</mat-label>
                  <textarea matInput rows="3" maxlength="1000" [(ngModel)]="comment" name="comment"></textarea>
                  <mat-hint align="end">{{ comment.length }}/1000</mat-hint>
                </mat-form-field>

                <h2>¿Querés que te contactemos? <span class="muted">(opcional)</span></h2>
                <mat-form-field appearance="outline" class="full">
                  <mat-label>Nombre</mat-label>
                  <input matInput [(ngModel)]="contactName" name="contact_name" maxlength="120" autocomplete="name" />
                </mat-form-field>
                <mat-form-field appearance="outline" class="full">
                  <mat-label>Mail</mat-label>
                  <input matInput type="email" [(ngModel)]="contactEmail" name="contact_email" autocomplete="email" />
                </mat-form-field>
                <mat-form-field appearance="outline" class="full">
                  <mat-label>Teléfono</mat-label>
                  <input matInput type="tel" [(ngModel)]="contactPhone" name="contact_phone" maxlength="40" autocomplete="tel" />
                </mat-form-field>
                @if (hasContact()) {
                  <mat-checkbox [(ngModel)]="consent" name="contact_consent">
                    Acepto que me contacten para resolver mi experiencia
                  </mat-checkbox>
                }

                <!-- Honeypot: hidden from people, bots tend to fill it. -->
                <div class="hp" aria-hidden="true">
                  <label>Sitio web <input type="text" [(ngModel)]="website" name="website" tabindex="-1" autocomplete="off" /></label>
                </div>
              </section>
            }

            @if (formError()) {
              <p class="error" role="alert">{{ formError() }}</p>
            }

            <button mat-flat-button color="primary" class="send" type="submit" [disabled]="score() === 0 || sending()">
              {{ sending() ? 'Enviando…' : 'Enviar' }}
            </button>
          </form>
        }
      }
    </main>
  `,
  styles: `
    :host { display: block; background: #fff; min-height: 100vh; }
    .rate { max-width: 480px; margin: 0 auto; padding: 24px 16px 40px; box-sizing: border-box; }
    header { text-align: center; margin-bottom: 16px; }
    .company { font-size: 20px; font-weight: 500; }
    .branch { color: rgba(0,0,0,.6); }
    h1 { font-size: 22px; font-weight: 500; text-align: center; margin: 16px 0 8px; }
    h2 { font-size: 15px; font-weight: 500; margin: 20px 0 8px; }
    .stars { display: flex; justify-content: center; gap: 4px; margin-bottom: 8px; }
    .star { background: none; border: none; padding: 4px; cursor: pointer; color: #bdbdbd; -webkit-tap-highlight-color: transparent; }
    .star mat-icon { font-size: 48px; width: 48px; height: 48px; }
    .star.on { color: #ffa000; }
    .star:focus-visible { outline: 2px solid #3f51b5; border-radius: 8px; }
    .full { width: 100%; }
    .send { width: 100%; height: 48px; font-size: 16px; margin-top: 16px; }
    .hp { position: absolute; left: -10000px; width: 1px; height: 1px; overflow: hidden; }
    .center { min-height: 70vh; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; gap: 8px; }
    .message mat-icon { font-size: 56px; width: 56px; height: 56px; color: rgba(0,0,0,.4); }
    .message mat-icon.ok { color: #e91e63; }
    mat-checkbox { display: block; margin: 4px 0 8px; }
  `,
})
export class RateComponent implements OnInit {
  private api = inject(PublicService);

  /** Route param (bound via withComponentInputBinding). */
  token = input.required<string>();

  state = signal<ViewState>('loading');
  info = signal<PublicBranch | null>(null);
  result = signal<PublicRatingResponse | null>(null);
  score = signal(0);
  hover = signal(0);
  sending = signal(false);
  formError = signal<string | null>(null);

  reasonId: number | null = null;
  comment = '';
  contactName = '';
  contactEmail = '';
  contactPhone = '';
  consent = false;
  website = '';

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.state.set('loading');
    this.api.branch(this.token()).subscribe({
      next: (info) => {
        this.info.set(info);
        this.state.set('form');
      },
      error: (err: HttpErrorResponse) => this.state.set(err.status === 404 ? 'inactive' : 'load-error'),
    });
  }

  hasContact(): boolean {
    return !!(this.contactName.trim() || this.contactEmail.trim() || this.contactPhone.trim());
  }

  submit(): void {
    if (this.score() === 0 || this.sending()) return;
    if (this.hasContact() && !this.consent) {
      this.formError.set('Para que te contactemos, marcá la casilla de consentimiento.');
      return;
    }
    this.sending.set(true);
    this.formError.set(null);

    const contact = this.hasContact();
    this.api
      .rate(this.token(), {
        score: this.score(),
        feedback_reason_id: this.reasonId,
        comment: this.comment.trim() || null,
        contact_name: contact ? this.contactName.trim() || null : null,
        contact_email: contact ? this.contactEmail.trim() || null : null,
        contact_phone: contact ? this.contactPhone.trim() || null : null,
        contact_consent: contact && this.consent,
        website: this.website,
      })
      .subscribe({
        next: (res) => {
          this.result.set(res);
          this.state.set('done');
        },
        error: (err: HttpErrorResponse) => {
          this.sending.set(false);
          if (err.status === 404) {
            this.state.set('inactive');
          } else if (err.status === 429) {
            this.formError.set(err.error?.message ?? 'Alcanzaste el límite de envíos. Probá de nuevo más tarde.');
          } else if (err.status === 422) {
            this.formError.set(firstValidationError(err) ?? 'Revisá los datos ingresados.');
          } else {
            this.formError.set('No pudimos enviar tu opinión. Revisá tu conexión y tocá "Enviar" de nuevo.');
          }
        },
      });
  }
}
