import type { Locator, Page } from '@playwright/test';

export class SiteHeader {
  constructor(page: Page) {
    this.page = page;
  }

  private readonly page: Page;

  signedInGreeting(firstName: string): Locator {
    return this.page.getByRole('link', { name: `Hi, ${firstName}`, exact: true });
  }
}
