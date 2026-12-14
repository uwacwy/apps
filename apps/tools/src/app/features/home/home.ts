import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';

import { AuthService } from '../../core/auth/auth.service';
import { pageTitle } from '../../page-title';

@Component({
  imports: [RouterLink],
  selector: 'app-home',
  template: `
    <div class="container stack page">
      <h1>Tools</h1>
      <p>
        Welcome{{ name() ? ', ' + name() : '' }}. Pick a tool to
        get started.
      </p>
      <ul class="tool-list">
        <li>
          <a routerLink="/urls">URL Manager</a>
          <p>
            Shorten links and create QR custom codes for print
            and social. Track clicks and scans to monitor
            campaign performance.
          </p>
        </li>
      </ul>
    </div>
  `,
})
export class Home {
  private readonly auth = inject(AuthService);

  constructor() {
    pageTitle('Tools');
  }

  protected name(): string {
    return this.auth.me()?.name ?? '';
  }
}
