import {
  computed,
  inject,
  Injectable,
  resource,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { type Org } from '@donate/shared/org';
import { map } from 'rxjs';

import { AdminApi } from '../../../api/admin-api';
import { AuthService } from '../../../core/auth/auth.service';

/** The organization being edited, shared by its settings pages. */
@Injectable()
export class OrgContext {
  readonly org = resource({
    loader: ({ params }) => this.api.getOrg(params),
    params: () => this.slug() || undefined,
  });
  /** The loaded organization (pages render only once it exists). */
  readonly current = computed<Org>(() => {
    if (!this.org.hasValue()) {
      throw new Error('Organization is not loaded yet.');
    }
    return this.org.value();
  });
  private readonly me = inject(AuthService).me;
  readonly isPlatformAdmin = computed(
    () => this.me()?.isPlatformAdmin === true,
  );
  readonly slug = toSignal(
    inject(ActivatedRoute).paramMap.pipe(
      map((params) => params.get('slug') ?? ''),
    ),
    { initialValue: '' },
  );
  private readonly api = inject(AdminApi);

  /** Replaces the cached organization after an update. */
  set(org: Org): void {
    this.org.set(org);
  }
}
