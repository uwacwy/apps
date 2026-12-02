import {
  provideHttpClient,
  withInterceptors,
} from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import {
  provideRouter,
  withComponentInputBinding,
} from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { authInterceptor } from '../core/auth/auth.interceptor';
import { AuthService } from '../core/auth/auth.service';

describe('URLs host integration', () => {
  afterEach(() => {
    TestBed.inject(HttpTestingController).verify();
  });

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        provideRouter(
          [
            {
              loadChildren: () =>
                import('./urls').then((module) => module.routes),
              path: 'urls',
            },
          ],
          withComponentInputBinding(),
        ),
        {
          provide: AuthService,
          useValue: {
            accessToken: () => Promise.resolve('placeholder'),
          },
        },
      ],
    });
  });

  it('loads the tool lazily and preserves host titles', async () => {
    const harness =
      await RouterTestingHarness.create('/urls/new');
    expect(harness.routeNativeElement?.textContent).toContain(
      'New short link',
    );
    expect(TestBed.inject(Title).getTitle()).toBe(
      'Short link · United Way Tools',
    );
  });

  it('uses the host HTTP interceptor for tool requests', async () => {
    const harness = await RouterTestingHarness.create('/urls');
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    const request = TestBed.inject(
      HttpTestingController,
    ).expectOne((req) => req.url === '/api/links');
    expect(request.request.headers.get('Authorization')).toBe(
      'Bearer placeholder',
    );
    request.flush({ items: [], total: 0 });
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(harness.routeNativeElement?.textContent).toContain(
      'No links match.',
    );
  });
});
