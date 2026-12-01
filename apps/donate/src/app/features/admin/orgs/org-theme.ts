import {
  Component,
  computed,
  inject,
  resource,
} from '@angular/core';

import { AdminApi } from '../../../api/admin-api';
import { apiErrorMessage } from '../../../api/api-error';
import { BrandService } from '../../../core/brand.service';
import { adminTitle } from '../admin-page';
import { resolveTheme } from '../theme/theme-css';
import {
  type PersistTheme,
  ThemeEditor,
} from '../theme/theme-editor';
import { OrgContext } from './org-context';

@Component({
  imports: [ThemeEditor],
  selector: 'app-org-theme',
  template: `
    <h1 i18n="@@orgThemeHeading">Colors</h1>
    <p i18n="@@orgThemeIntro">
      Choose colors for your giving page. Every text and
      background combination must reach a contrast ratio of at
      least 4.5:1 so the page stays readable for everyone.
    </p>
    <p i18n="@@orgThemeInherit">
      Colors you leave at their default follow the site colors.
    </p>

    @if (styles.isLoading() || platform.isLoading()) {
      <p role="status" i18n="@@orgThemeLoading">
        Loading colors…
      </p>
    } @else if (loadError(); as message) {
      <p class="field__error" role="alert">{{ message }}</p>
    } @else {
      <app-theme-editor
        resetMessage="Your giving page will use the site colors."
        i18n-resetMessage="@@orgThemeResetMessage"
        [base]="base()"
        [css]="styles.value() ?? null"
        [persist]="persist"
        [siteName]="brand.brand().name"
      />
    }
  `,
})
export class OrgThemePage {
  /** Site colors: what the organization inherits. */
  protected readonly platform = resource({
    loader: () => this.api.getPlatformStyles(),
  });
  protected readonly base = computed(() =>
    resolveTheme(this.platform.value() ?? null),
  );
  protected readonly brand = inject(BrandService);
  protected readonly ctx = inject(OrgContext);
  protected readonly styles = resource({
    loader: ({ params }) => this.api.getStyles(params),
    params: () => this.ctx.current().slug,
  });
  protected readonly loadError = computed(() => {
    const error = this.styles.error() ?? this.platform.error();
    return error ? apiErrorMessage(error) : null;
  });
  private readonly api = inject(AdminApi);
  constructor() {
    adminTitle(
      () =>
        $localize`:@@orgThemeTitle:Colors – ${this.ctx.current().name}:orgName:`,
    );
  }

  protected readonly persist: PersistTheme = async (css) => {
    const slug = this.ctx.current().slug;
    if (css) {
      await this.api.putStyles(slug, css);
    } else {
      await this.api.deleteStyles(slug);
    }
    this.styles.set(css);
  };
}
