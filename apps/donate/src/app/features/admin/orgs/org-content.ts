import {
  Component,
  computed,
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
  pattern,
  required,
  type TreeValidationResult,
} from '@angular/forms/signals';
import { type OrgContent } from '@donate/shared/org';

import { AdminApi } from '../../../api/admin-api';
import { apiErrorMessage } from '../../../api/api-error';
import { ErrorSummary } from '../../../ui/error-summary';
import { FieldA11y } from '../../../ui/field-a11y';
import { FieldErrors } from '../../../ui/field-errors';
import { adminTitle } from '../admin-page';
import { OrgContext } from './org-context';

const DEFAULT_LOCALE = 'en-US';
const LOCALE_PATTERN = /^[a-z]{2,3}(?:-[A-Z]{2})?$/;

interface ContentModel {
  appealMarkdown: string;
  seoDescription: string;
  seoTitle: string;
  signInLabel: string;
}

function toModel(content: null | OrgContent): ContentModel {
  return {
    appealMarkdown: content?.appealMarkdown ?? '',
    seoDescription: content?.seoDescription ?? '',
    seoTitle: content?.seoTitle ?? '',
    signInLabel: content?.signInLabel ?? '',
  };
}

const blankToNull = (value: string) => value.trim() || null;

@Component({
  imports: [
    ErrorSummary,
    FieldA11y,
    FieldErrors,
    FormField,
    FormRoot,
  ],
  selector: 'app-org-content',
  templateUrl: './org-content.html',
})
export class OrgContentPage {
  protected readonly content = resource({
    loader: ({ params }) =>
      this.api.getContent(params.slug, params.locale),
    params: () => ({
      locale: this.locale(),
      slug: this.ctx.current().slug,
    }),
  });
  private readonly model = linkedSignal<ContentModel>(() =>
    toModel(
      this.content.hasValue() ? this.content.value() : null,
    ),
  );
  protected readonly contentForm = form(
    this.model,
    (path) => {
      maxLength(path.appealMarkdown, 20_000, {
        message: $localize`:@@orgContentAppealLong:The appeal must be 20,000 characters or fewer.`,
      });
      maxLength(path.seoTitle, 120, {
        message: $localize`:@@orgContentSeoTitleLong:The search title must be 120 characters or fewer.`,
      });
      maxLength(path.seoDescription, 300, {
        message: $localize`:@@orgContentSeoDescriptionLong:The search description must be 300 characters or fewer.`,
      });
      maxLength(path.signInLabel, 60, {
        message: $localize`:@@orgContentSignInLabelLong:The button text must be 60 characters or fewer.`,
      });
    },
    {
      submission: {
        action: async (field): Promise<TreeValidationResult> => {
          this.saved.set('');
          const value = field().value();
          try {
            const content = await this.api.putContent(
              this.ctx.current().slug,
              this.locale(),
              {
                appealMarkdown: value.appealMarkdown,
                seoDescription: blankToNull(
                  value.seoDescription,
                ),
                seoTitle: blankToNull(value.seoTitle),
                signInLabel: blankToNull(value.signInLabel),
              },
            );
            this.summary().hide();
            this.content.set(content);
            this.saved.set(
              $localize`:@@orgContentSaved:Page content saved.`,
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
  protected readonly ctx = inject(OrgContext);
  protected readonly loadError = computed(() =>
    this.content.error()
      ? apiErrorMessage(this.content.error())
      : null,
  );
  protected readonly locale = signal(DEFAULT_LOCALE);
  private readonly localeModel = signal({
    locale: DEFAULT_LOCALE,
  });
  protected readonly localeForm = form(
    this.localeModel,
    (path) => {
      required(path.locale, {
        message: $localize`:@@orgContentLocaleRequired:Enter a language tag.`,
      });
      pattern(path.locale, LOCALE_PATTERN, {
        message: $localize`:@@orgContentLocalePattern:Use a language tag such as "en-US" or "es".`,
      });
    },
  );
  protected readonly preview = signal<null | string>(null);
  protected readonly previewError = signal<null | string>(null);
  protected readonly saved = signal('');
  private readonly api = inject(AdminApi);
  private readonly summary = viewChild.required(ErrorSummary);

  constructor() {
    adminTitle(
      () =>
        $localize`:@@orgContentTitle:Page content – ${this.ctx.current().name}:orgName:`,
    );
  }

  protected changeLocale(event: Event): void {
    event.preventDefault();
    const field = this.localeForm.locale;
    field().markAsTouched();
    if (field().invalid()) {
      field().focusBoundControl();
      return;
    }
    this.preview.set(null);
    this.saved.set('');
    this.locale.set(field().value());
  }

  protected async showPreview(): Promise<void> {
    this.previewError.set(null);
    try {
      const { html } = await this.api.previewMarkdown(
        this.contentForm.appealMarkdown().value(),
      );
      this.preview.set(html);
    } catch (error: unknown) {
      this.previewError.set(apiErrorMessage(error));
    }
  }
}
