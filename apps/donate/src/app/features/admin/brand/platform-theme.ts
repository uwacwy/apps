import {
  Component,
  computed,
  inject,
  resource,
} from '@angular/core';
import { DEFAULT_THEME } from '@donate/shared/theme';

import { AdminApi } from '../../../api/admin-api';
import { apiErrorMessage } from '../../../api/api-error';
import { BrandService } from '../../../core/brand.service';
import { adminTitle } from '../admin-page';
import {
  type PersistTheme,
  ThemeEditor,
} from '../theme/theme-editor';

@Component({
  imports: [ThemeEditor],
  selector: 'app-platform-theme',
  template: `
    <h1 i18n="@@platformThemeHeading">Site colors</h1>
    <p i18n="@@platformThemeIntro">
      Choose the colors used across the portal. Partner
      organizations start from these colors and may override them
      on their own pages. Every text and background combination
      must reach a contrast ratio of at least 4.5:1 so the site
      stays readable for everyone.
    </p>
    <p class="notice" i18n="@@platformThemeOrgNotice">
      Organization colors were checked against the site colors
      when they were saved. After changing these colors, review
      partner pages that set their own colors.
    </p>

    @if (styles.isLoading()) {
      <p role="status" i18n="@@platformThemeLoading">
        Loading colors…
      </p>
    } @else if (loadError(); as message) {
      <p class="field__error" role="alert">{{ message }}</p>
    } @else {
      <app-theme-editor
        resetMessage="The site will use the built-in default colors."
        i18n-resetMessage="@@platformThemeResetMessage"
        [base]="defaults"
        [css]="styles.value() ?? null"
        [persist]="persist"
        [siteName]="brand.brand().name"
      />
    }
  `,
})
export class PlatformThemePage {
  protected readonly brand = inject(BrandService);
  protected readonly defaults = DEFAULT_THEME;
  protected readonly styles = resource({
    loader: () => this.api.getPlatformStyles(),
  });
  protected readonly loadError = computed(() =>
    this.styles.error()
      ? apiErrorMessage(this.styles.error())
      : null,
  );
  private readonly api = inject(AdminApi);
  constructor() {
    adminTitle(
      () => $localize`:@@platformThemeTitle:Site colors`,
    );
  }

  protected readonly persist: PersistTheme = async (css) => {
    if (css) {
      await this.api.putPlatformStyles(css);
    } else {
      await this.api.deletePlatformStyles();
    }
    this.styles.set(css);
    // Apply the new site stylesheet to the admin UI right away.
    await this.brand.reload();
  };
}
