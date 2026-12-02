import { LiveAnnouncer } from '@angular/cdk/a11y';
import { NgOptimizedImage } from '@angular/common';
import {
  afterNextRender,
  Component,
  DestroyRef,
  type ElementRef,
  inject,
  Injector,
  viewChild,
} from '@angular/core';
import { Title } from '@angular/platform-browser';
import {
  NavigationEnd,
  Router,
  RouterLink,
  RouterLinkActive,
  RouterOutlet,
} from '@angular/router';
import { filter, skip } from 'rxjs';

import { AuthService } from './core/auth/auth.service';

@Component({
  imports: [
    NgOptimizedImage,
    RouterLink,
    RouterLinkActive,
    RouterOutlet,
  ],
  selector: 'app-root',
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App {
  protected readonly auth = inject(AuthService);
  private readonly announcer = inject(LiveAnnouncer);
  private readonly injector = inject(Injector);
  private readonly main =
    viewChild.required<ElementRef<HTMLElement>>('main');
  private readonly router = inject(Router);
  private readonly title = inject(Title);

  constructor() {
    // After client-side navigation, move focus to the new content and
    // announce the page title, as a full page load would.
    const subscription = this.router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        skip(1),
      )
      .subscribe(() => {
        afterNextRender(
          () => {
            this.focusMain();
            void this.announcer.announce(
              this.title.getTitle(),
              'polite',
            );
          },
          { injector: this.injector },
        );
      });
    inject(DestroyRef).onDestroy(() => {
      subscription.unsubscribe();
    });
    void this.auth
      .ready()
      .then(() => this.auth.loadMe())
      .catch(() => undefined);
  }

  protected async signOut(): Promise<void> {
    await this.auth.signOut();
    await this.router.navigate(['/sign-in']);
  }

  protected skipToMain(event: Event): void {
    event.preventDefault();
    this.focusMain();
  }

  private focusMain(): void {
    this.main().nativeElement.focus();
  }
}
