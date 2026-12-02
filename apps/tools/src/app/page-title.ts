import { inject } from '@angular/core';
import { Title } from '@angular/platform-browser';

/** Sets the document title (announced after navigation by the shell). */
export function pageTitle(
  title: string,
  service = inject(Title),
): void {
  service.setTitle(`${title} · United Way Tools`);
}
