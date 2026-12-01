import { NgOptimizedImage } from '@angular/common';
import {
  Component,
  type ElementRef,
  inject,
  linkedSignal,
  resource,
  signal,
  viewChild,
} from '@angular/core';
import {
  form,
  FormField,
  FormRoot,
  maxLength,
  required,
  type TreeValidationResult,
  validate,
} from '@angular/forms/signals';

import { AdminApi } from '../../../api/admin-api';
import { apiErrorMessage } from '../../../api/api-error';
import { ConfirmButton } from '../../../ui/confirm-button';
import { ErrorSummary } from '../../../ui/error-summary';
import { FieldA11y } from '../../../ui/field-a11y';
import { FieldErrors } from '../../../ui/field-errors';
import { adminTitle } from '../admin-page';
import { OrgContext } from './org-context';

const MAX_BYTES = 5 * 1024 * 1024;
const TYPES = new Set([
  'image/gif',
  'image/jpeg',
  'image/png',
  'image/svg+xml',
  'image/webp',
]);
const ACCEPT = [...TYPES, '.svg'].join(',');

@Component({
  imports: [
    ConfirmButton,
    ErrorSummary,
    FieldA11y,
    FieldErrors,
    FormField,
    FormRoot,
    NgOptimizedImage,
  ],
  selector: 'app-org-logo',
  template: `
    <h1 i18n="@@orgLogoHeading">Logo</h1>
    <p i18n="@@orgLogoIntro">
      Your logo appears at the top of your giving page. Upload an
      SVG, PNG, JPEG, GIF or WebP image up to 5 MB. SVG stays
      sharp at every size; other images are resized
      automatically.
    </p>

    @if (manifest.value(); as manifest) {
      @if (manifest.assets.logo; as logo) {
        <figure class="logo-preview">
          <img
            [alt]="logo.alt"
            [height]="logo.height"
            [ngSrc]="logo.src"
            [width]="logo.width"
          />
          <figcaption>
            <span i18n="@@orgLogoCurrentAlt"
              >Alternative text:</span
            >
            {{ logo.alt }}
          </figcaption>
        </figure>
        <app-confirm-button
          confirmLabel="Remove logo"
          i18n-confirmLabel="@@orgLogoRemoveConfirm"
          message="The giving page will show your organization's name instead."
          i18n-message="@@orgLogoRemoveMessage"
          title="Remove the logo?"
          i18n-title="@@orgLogoRemoveTitle"
          (confirmed)="remove()"
          i18n="@@orgLogoRemove"
          >Remove logo</app-confirm-button
        >

        <h2 i18n="@@orgLogoDisplayHeading">Display</h2>
        <form (submit)="saveDisplay($event)">
          <label class="choice">
            <input
              aria-describedby="logo-includes-name-hint"
              type="checkbox"
              [checked]="includesName()"
              (change)="onIncludesName($event)"
            />
            <span i18n="@@orgLogoIncludesNameLabel"
              >The logo includes our organization's name</span
            >
          </label>
          <p
            class="field__hint"
            id="logo-includes-name-hint"
            i18n="@@orgLogoIncludesNameHint"
          >
            Hides the name heading on your giving page so it
            isn't shown twice. Screen readers still announce it.
          </p>
          <div class="actions">
            <button
              class="button"
              type="submit"
              [disabled]="savingDisplay()"
              i18n="@@orgLogoDisplaySave"
            >
              Save display setting
            </button>
          </div>
        </form>
      } @else {
        <p i18n="@@orgLogoNone">No logo has been uploaded.</p>
      }
    }

    <h2 i18n="@@orgLogoUploadHeading">Upload a new logo</h2>
    <app-error-summary [form]="logoForm" />
    <form [formRoot]="logoForm">
      <div class="field">
        <label
          class="field__label"
          for="logo-file"
          i18n="@@orgLogoFileLabel"
          >Logo image</label
        >
        <app-field-errors
          [field]="logoForm.file"
          for="logo-file"
        />
        <input
          #file
          [accept]="accept"
          class="field__control"
          id="logo-file"
          type="file"
          [appFieldA11y]="logoForm.file"
          (change)="onFile($event)"
        />
      </div>
      <div class="field">
        <label
          class="field__label"
          for="logo-alt"
          i18n="@@orgLogoAltLabel"
          >Alternative text</label
        >
        <p
          class="field__hint"
          id="logo-alt-hint"
          i18n="@@orgLogoAltHint"
        >
          Describe the logo for people who can't see it, usually
          your organization's name, for example "University of
          Wyoming".
        </p>
        <app-field-errors
          [field]="logoForm.alt"
          for="logo-alt"
        />
        <input
          class="field__control"
          id="logo-alt"
          type="text"
          [appFieldA11y]="logoForm.alt"
          [formField]="logoForm.alt"
          [hasHint]="true"
        />
      </div>
      <div class="actions">
        <button
          class="button"
          type="submit"
          [disabled]="logoForm().submitting()"
          i18n="@@orgLogoUpload"
        >
          Upload logo
        </button>
      </div>
    </form>
    <p class="status-message" role="status">{{ status() }}</p>
  `,
})
export class OrgLogoPage {
  protected readonly accept = ACCEPT;
  protected readonly ctx = inject(OrgContext);
  protected readonly includesName = linkedSignal(
    () => this.ctx.current().logoIncludesName,
  );
  private readonly model = linkedSignal(() => ({
    alt: this.ctx.current().logoAlt ?? this.ctx.current().name,
    file: null as File | null,
  }));
  protected readonly logoForm = form(
    this.model,
    (path) => {
      validate(path.file, ({ value }) => {
        const file = value();
        if (!file) {
          return {
            kind: 'required',
            message: $localize`:@@orgLogoFileRequired:Choose an image to upload.`,
          };
        }
        if (!isSupported(file)) {
          return {
            kind: 'type',
            message: $localize`:@@orgLogoFileType:The logo must be an SVG, PNG, JPEG, GIF or WebP image.`,
          };
        }
        if (file.size > MAX_BYTES) {
          return {
            kind: 'size',
            message: $localize`:@@orgLogoFileSize:The logo must be 5 MB or smaller.`,
          };
        }
        return undefined;
      });
      required(path.alt, {
        message: $localize`:@@orgLogoAltRequired:Enter alternative text for the logo.`,
      });
      maxLength(path.alt, 250, {
        message: $localize`:@@orgLogoAltLong:Alternative text must be 250 characters or fewer.`,
      });
    },
    {
      submission: {
        action: async (field): Promise<TreeValidationResult> => {
          this.status.set('');
          const { alt, file } = field().value();
          if (!file) return undefined;
          try {
            const manifest = await this.api.putLogo(
              this.ctx.current().slug,
              file,
              alt.trim(),
            );
            this.summary().hide();
            this.manifest.set(manifest);
            this.fileInput().nativeElement.value = '';
            field.file().value.set(null);
            field.file().reset();
            this.status.set(
              $localize`:@@orgLogoUploaded:Logo uploaded.`,
            );
            return undefined;
          } catch (error: unknown) {
            this.summary().show();
            return {
              fieldTree: field,
              kind: 'server',
              message: apiErrorMessage(error),
            };
          }
        },
        onInvalid: () => {
          this.summary().show();
        },
      },
    },
  );
  protected readonly manifest = resource({
    loader: ({ params }) => this.api.getManifest(params),
    params: () => this.ctx.current().slug,
  });
  protected readonly savingDisplay = signal(false);
  protected readonly status = signal('');
  private readonly api = inject(AdminApi);
  private readonly fileInput =
    viewChild.required<ElementRef<HTMLInputElement>>('file');
  private readonly summary = viewChild.required(ErrorSummary);

  constructor() {
    adminTitle(
      () =>
        $localize`:@@orgLogoTitle:Logo – ${this.ctx.current().name}:orgName:`,
    );
  }

  protected onFile(event: Event): void {
    const input = event.target as HTMLInputElement;
    const field = this.logoForm.file();
    field.value.set(input.files?.[0] ?? null);
    field.markAsTouched();
  }

  protected onIncludesName(event: Event): void {
    this.includesName.set(
      (event.target as HTMLInputElement).checked,
    );
  }

  protected async remove(): Promise<void> {
    this.status.set('');
    try {
      await this.api.deleteLogo(this.ctx.current().slug);
      this.manifest.reload();
      this.status.set(
        $localize`:@@orgLogoRemoved:Logo removed.`,
      );
    } catch (error: unknown) {
      this.status.set(apiErrorMessage(error));
    }
  }

  protected async saveDisplay(event: Event): Promise<void> {
    event.preventDefault();
    this.status.set('');
    this.savingDisplay.set(true);
    try {
      const org = await this.api.updateOrg(
        this.ctx.current().slug,
        { logoIncludesName: this.includesName() },
      );
      this.ctx.set(org);
      this.manifest.reload();
      this.status.set(
        $localize`:@@orgLogoDisplaySaved:Display setting saved.`,
      );
    } catch (error: unknown) {
      this.status.set(apiErrorMessage(error));
    } finally {
      this.savingDisplay.set(false);
    }
  }
}

/** Some platforms report no MIME type for SVG files. */
function isSupported(file: File): boolean {
  return (
    TYPES.has(file.type) ||
    (!file.type && /\.svg$/i.test(file.name))
  );
}
