import {
  DOCUMENT,
  inject,
  Service,
  signal,
} from '@angular/core';

import type { QrFormat } from '../pages/link-detail/qr-design';

/**
 * Clipboard and download helpers that report results through one
 * polite live region, rendered wherever `message` is bound.
 */
@Service()
export class QrClipboard {
  readonly #message = signal('');
  readonly message = this.#message.asReadonly();
  readonly #document = inject(DOCUMENT);
  #timer: ReturnType<typeof setTimeout> | undefined;

  async copyImage(
    path: string,
    format: QrFormat,
  ): Promise<void> {
    try {
      const response = await fetch(path);
      if (!response.ok) {
        throw new Error(String(response.status));
      }
      // Browsers only accept PNG for image pastes; SVG goes as markup.
      if (format === 'svg') {
        await navigator.clipboard.writeText(
          await response.text(),
        );
        this.announce('SVG markup copied to the clipboard.');
        return;
      }
      await navigator.clipboard.write([
        new ClipboardItem({
          'image/png': await response.blob(),
        }),
      ]);
      this.announce(
        'Image copied. Paste it into your document.',
      );
    } catch {
      this.announce(
        'Your browser blocked copying the image. Download it instead.',
      );
    }
  }

  async copyText(text: string): Promise<void> {
    await navigator.clipboard.writeText(text);
    this.announce('Copied to the clipboard.');
  }

  download(path: string, filename: string): void {
    const a = this.#document.createElement('a');
    a.href = path;
    a.download = filename;
    a.click();
  }

  private announce(message: string): void {
    clearTimeout(this.#timer);
    this.#message.set(message);
    this.#timer = setTimeout(() => this.#message.set(''), 4000);
  }
}
