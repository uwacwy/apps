import { TestBed } from '@angular/core/testing';
import {
  type AdminInvite,
  type AdminList,
} from '@donate/shared/admin';

import { expectNoAxeViolations } from '../../../../testing/axe';
import {
  AdminApi,
  type AdminScope,
} from '../../../api/admin-api';
import { AdminsList } from './admins-list';

const scope: AdminScope = {
  base: '/api/admin/orgs/uwyo/admins',
};

class FakeAdminApi {
  invites: string[] = [];
  list: AdminList = {
    invites: [
      {
        createdAt: '2026-01-02T00:00:00.000Z',
        email: 'pending@example.edu',
        id: '00000000-0000-4000-8000-000000000002',
      },
    ],
    members: [
      {
        connectorId: 'org-uwyo',
        createdAt: '2026-01-01T00:00:00.000Z',
        email: 'jane.doe@example.edu',
        id: '00000000-0000-4000-8000-000000000001',
        name: 'Jane Doe',
        userId: '00000000-0000-4000-8000-000000000003',
      },
    ],
  };

  invite(
    _scope: AdminScope,
    email: string,
  ): Promise<AdminInvite> {
    this.invites.push(email);
    return Promise.resolve({
      createdAt: '2026-01-03T00:00:00.000Z',
      email,
      id: '00000000-0000-4000-8000-000000000004',
    });
  }

  listAdmins(): Promise<AdminList> {
    return Promise.resolve(this.list);
  }
}

async function render() {
  const api = new FakeAdminApi();
  TestBed.configureTestingModule({
    providers: [{ provide: AdminApi, useValue: api }],
  });
  const fixture = TestBed.createComponent(AdminsList);
  fixture.componentRef.setInput('scope', scope);
  await fixture.whenStable();
  return {
    api,
    fixture,
    root: fixture.nativeElement as HTMLElement,
  };
}

/** Lets async submission handlers and the following render finish. */
async function settle(fixture: {
  whenStable(): Promise<unknown>;
}): Promise<void> {
  for (let i = 0; i < 3; i++) {
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
  }
  await new Promise((resolve) => requestAnimationFrame(resolve));
}

describe('AdminsList', () => {
  it('lists administrators and invitations in captioned tables', async () => {
    const { root } = await render();
    const captions = [...root.querySelectorAll('caption')].map(
      (c) => c.textContent.trim(),
    );
    expect(captions).toEqual([
      'Administrators',
      'Pending invitations',
    ]);
    expect(root.textContent).toContain('jane.doe@example.edu');
    expect(root.textContent).toContain('pending@example.edu');
  });

  it('has no axe violations', async () => {
    const { root } = await render();
    await expectNoAxeViolations(root);
  });

  it('reports an invalid email in an error summary', async () => {
    const { api, fixture, root } = await render();
    const input =
      root.querySelector<HTMLInputElement>('#invite-email');
    if (!input) throw new Error('missing email input');
    input.value = 'not-an-email';
    input.dispatchEvent(new Event('input'));
    input.form
      ?.querySelector<HTMLButtonElement>('button[type=submit]')
      ?.click();
    await settle(fixture);

    const summary = root.querySelector('.error-summary');
    expect(summary?.textContent).toContain(
      'Enter an email address like',
    );
    expect(document.activeElement).toBe(summary);
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.getAttribute('aria-describedby')).toBe(
      'invite-email-error',
    );
    expect(api.invites).toEqual([]);
  });

  it('sends an invitation and announces it', async () => {
    const { api, fixture, root } = await render();
    const input =
      root.querySelector<HTMLInputElement>('#invite-email');
    if (!input) throw new Error('missing email input');
    input.value = 'new.admin@example.edu';
    input.dispatchEvent(new Event('input'));
    input.form
      ?.querySelector<HTMLButtonElement>('button[type=submit]')
      ?.click();
    await settle(fixture);

    expect(api.invites).toEqual(['new.admin@example.edu']);
    expect(
      root.querySelector('[role=status]')?.textContent,
    ).toContain('new.admin@example.edu');
    expect(input.value).toBe('');
  });
});
