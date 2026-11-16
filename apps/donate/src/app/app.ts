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
  RouterOutlet,
} from '@angular/router';
import { filter, skip } from 'rxjs';

import { BrandService } from './core/brand.service';

@Component({
  imports: [NgOptimizedImage, RouterLink, RouterOutlet],
  selector: 'app-root',
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App {
  protected readonly brand = inject(BrandService).brand;
  private readonly announcer = inject(LiveAnnouncer);
  private readonly injector = inject(Injector);
  private readonly main =
    viewChild.required<ElementRef<HTMLElement>>('main');
  private readonly title = inject(Title);

  constructor() {
    // After client-side navigation, move focus to the new content and
    // announce the page title, as a full page load would.
    const subscription = inject(Router)
      .events.pipe(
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
  }

  protected skipToMain(event: Event): void {
    event.preventDefault();
    this.focusMain();
  }

  private focusMain(): void {
    this.main().nativeElement.focus();
  }
}
