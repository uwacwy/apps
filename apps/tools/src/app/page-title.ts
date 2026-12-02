import { inject } from '@angular/core';
import { Title } from '@angular/platform-browser';

/** Sets the document title (announced after navigation by the shell). */
export function pageTitle(title: string): void {
  inject(Title).setTitle(`${title} · United Way Tools`);
}
