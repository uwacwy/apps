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
  disabled,
  email,
  form,
  FormField,
  FormRoot,
  maxLength,
  pattern,
  required,
  type TreeValidationResult,
} from '@angular/forms/signals';
import { type BrandConfig } from '@donate/shared/brand';

import { AdminApi } from '../../../api/admin-api';
import { apiErrorMessage } from '../../../api/api-error';
import { BrandService } from '../../../core/brand.service';
import { ErrorSummary } from '../../../ui/error-summary';
import { FieldA11y } from '../../../ui/field-a11y';
import { FieldErrors } from '../../../ui/field-errors';
import { adminTitle } from '../admin-page';

type BrandKey = keyof BrandModel;

interface BrandModel {
  footerMarkdown: string;
  homepageUrl: string;
  legalName: string;
  name: string;
  privacyUrl: string;
  seoDescription: string;
  seoTitle: string;
  shortName: string;
  siteUrl: string;
  supportEmail: string;
  supportPhone: string;
  taxId: string;
  termsUrl: string;
}

interface FieldDef {
  autocomplete?: string;
  hint?: string;
  key: BrandKey;
  label: string;
  /** Dotted `BrandConfig` key, as reported in `locked`. */
  path: string;
  type: 'email' | 'tel' | 'text' | 'textarea' | 'url';
}

const URL_KEYS = [
  'homepageUrl',
  'privacyUrl',
  'siteUrl',
  'termsUrl',
] as const satisfies readonly BrandKey[];

const GROUPS: readonly {
  fields: readonly FieldDef[];
  legend: string;
}[] = [
  {
    fields: [
      {
        hint: $localize`:@@brandNameHint:Shown in the header, page titles and emails.`,
        key: 'name',
        label: $localize`:@@brandNameLabel:Organization name`,
        path: 'name',
        type: 'text',
      },
      {
        hint: $localize`:@@brandShortNameHint:Used where space is limited, such as the browser tab.`,
        key: 'shortName',
        label: $localize`:@@brandShortNameLabel:Short name`,
        path: 'shortName',
        type: 'text',
      },
      {
        key: 'legalName',
        label: $localize`:@@brandLegalNameLabel:Legal name`,
        path: 'legalName',
        type: 'text',
      },
      {
        hint: $localize`:@@brandTaxIdHint:Your EIN, shown so donors can claim deductions.`,
        key: 'taxId',
        label: $localize`:@@brandTaxIdLabel:Tax ID`,
        path: 'taxId',
        type: 'text',
      },
    ],
    legend: $localize`:@@brandIdentityLegend:Identity`,
  },
  {
    fields: [
      {
        hint: $localize`:@@brandSiteUrlHint:This portal's public address, used for links in search results.`,
        key: 'siteUrl',
        label: $localize`:@@brandSiteUrlLabel:Portal address`,
        path: 'siteUrl',
        type: 'url',
      },
      {
        key: 'homepageUrl',
        label: $localize`:@@brandHomepageLabel:Main website`,
        path: 'homepageUrl',
        type: 'url',
      },
      {
        key: 'privacyUrl',
        label: $localize`:@@brandPrivacyLabel:Privacy policy`,
        path: 'privacyUrl',
        type: 'url',
      },
      {
        key: 'termsUrl',
        label: $localize`:@@brandTermsLabel:Terms of use`,
        path: 'termsUrl',
        type: 'url',
      },
    ],
    legend: $localize`:@@brandLinksLegend:Links`,
  },
  {
    fields: [
      {
        autocomplete: 'off',
        key: 'supportEmail',
        label: $localize`:@@brandSupportEmailLabel:Support email`,
        path: 'supportEmail',
        type: 'email',
      },
      {
        autocomplete: 'off',
        key: 'supportPhone',
        label: $localize`:@@brandSupportPhoneLabel:Support phone`,
        path: 'supportPhone',
        type: 'tel',
      },
    ],
    legend: $localize`:@@brandContactLegend:Contact`,
  },
  {
    fields: [
      {
        hint: $localize`:@@brandSeoTitleHint:Title of the home page in search results.`,
        key: 'seoTitle',
        label: $localize`:@@brandSeoTitleLabel:Search title`,
        path: 'seo.title',
        type: 'text',
      },
      {
        hint: $localize`:@@brandSeoDescriptionHint:One or two sentences shown under the title in search results.`,
        key: 'seoDescription',
        label: $localize`:@@brandSeoDescriptionLabel:Search description`,
        path: 'seo.description',
        type: 'textarea',
      },
      {
        hint: $localize`:@@brandFooterHint:Markdown shown at the bottom of every page.`,
        key: 'footerMarkdown',
        label: $localize`:@@brandFooterLabel:Footer text`,
        path: 'footerMarkdown',
        type: 'textarea',
      },
    ],
    legend: $localize`:@@brandSearchLegend:Search and footer`,
  },
];

function toModel(config: BrandConfig | undefined): BrandModel {
  return {
    footerMarkdown: config?.footerMarkdown ?? '',
    homepageUrl: config?.homepageUrl ?? '',
    legalName: config?.legalName ?? '',
    name: config?.name ?? '',
    privacyUrl: config?.privacyUrl ?? '',
    seoDescription: config?.seo.description ?? '',
    seoTitle: config?.seo.title ?? '',
    shortName: config?.shortName ?? '',
    siteUrl: config?.siteUrl ?? '',
    supportEmail: config?.supportEmail ?? '',
    supportPhone: config?.supportPhone ?? '',
    taxId: config?.taxId ?? '',
    termsUrl: config?.termsUrl ?? '',
  };
}

const opt = (value: string): string | undefined =>
  value.trim() || undefined;

@Component({
  imports: [
    ErrorSummary,
    FieldA11y,
    FieldErrors,
    FormField,
    FormRoot,
  ],
  selector: 'app-brand-settings',
  templateUrl: './brand-settings.html',
})
export class BrandSettingsPage {
  protected readonly settings = resource({
    loader: () => this.api.getBrand(),
  });
  private readonly model = linkedSignal(() =>
    toModel(this.settings.value()?.config),
  );
  protected readonly brandForm = form(
    this.model,
    (path) => {
      for (const group of GROUPS) {
        for (const field of group.fields) {
          disabled(path[field.key], {
            when: () =>
              this.locked().has(field.path)
                ? $localize`:@@brandLockedReason:Set by the server's environment.`
                : false,
          });
        }
      }
      required(path.name, {
        message: $localize`:@@brandNameRequired:Enter the organization's name.`,
      });
      maxLength(path.name, 200, {
        message: $localize`:@@brandNameLong:The name must be 200 characters or fewer.`,
      });
      for (const key of URL_KEYS) {
        pattern(path[key], /^(?:https?:\/\/\S+)?$/i, {
          message: $localize`:@@brandUrlInvalid:Enter a full address that starts with https://.`,
        });
      }
      email(path.supportEmail, {
        message: $localize`:@@brandEmailInvalid:Enter an email address like help@example.org.`,
      });
      maxLength(path.footerMarkdown, 5000, {
        message: $localize`:@@brandFooterLong:The footer must be 5000 characters or fewer.`,
      });
    },
    {
      submission: {
        action: async (field): Promise<TreeValidationResult> => {
          this.status.set('');
          const v = field().value();
          const current = this.settings.value()?.config;
          try {
            const settings = await this.api.putBrand({
              footerMarkdown: opt(v.footerMarkdown),
              homepageUrl: opt(v.homepageUrl),
              legalName: opt(v.legalName),
              logo: current?.logo,
              name: v.name.trim(),
              privacyUrl: opt(v.privacyUrl),
              seo: {
                description: opt(v.seoDescription),
                title: opt(v.seoTitle),
              },
              shortName: opt(v.shortName),
              siteUrl: opt(v.siteUrl),
              supportEmail: opt(v.supportEmail),
              supportPhone: opt(v.supportPhone),
              taxId: opt(v.taxId),
              termsUrl: opt(v.termsUrl),
            });
            this.summary()?.hide();
            this.settings.set(settings);
            void this.brand.reload();
            this.status.set(
              $localize`:@@brandSaved:Site branding saved.`,
            );
            return undefined;
          } catch (error: unknown) {
            this.summary()?.show();
            return {
              fieldTree: field,
              kind: 'server',
              message: apiErrorMessage(error),
            };
          }
        },
        onInvalid: () => {
          this.summary()?.show();
        },
      },
    },
  );
  protected readonly groups = GROUPS;
  protected readonly loadError = computed(() =>
    this.settings.error()
      ? apiErrorMessage(this.settings.error())
      : null,
  );
  protected readonly locked = computed(
    () => new Set(this.settings.value()?.locked ?? []),
  );
  protected readonly status = signal('');
  private readonly api = inject(AdminApi);
  private readonly brand = inject(BrandService);
  private readonly summary = viewChild(ErrorSummary);

  constructor() {
    adminTitle(() => $localize`:@@brandTitle:Site branding`);
  }
}
