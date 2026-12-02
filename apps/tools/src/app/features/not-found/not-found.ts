import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

import { pageTitle } from '../../page-title';

@Component({
  imports: [RouterLink],
  selector: 'app-not-found',
  template: `
    <div class="container stack page">
      <h1>Page not found</h1>
      <p><a routerLink="/">Back to the tools</a></p>
    </div>
  `,
})
export class NotFound {
  constructor() {
    pageTitle('Page not found');
  }
}
