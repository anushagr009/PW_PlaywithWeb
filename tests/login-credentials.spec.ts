import { expect, test } from '@playwright/test';
import { SiteHeader } from '../pages/site-header.component';
import { LoginPage } from '../pages/login.page';

test.use({ screenshot: 'off', trace: 'off', video: 'off' });

test('signs in and displays the personalized greeting', async ({ page }) => {
  const email = process.env.LOGIN_EMAIL;
  const password = process.env.LOGIN_PASSWORD;

  if (!email || !password) {
    throw new Error('LOGIN_EMAIL and LOGIN_PASSWORD must be set in the project .env file.');
  }

  const loginPage = new LoginPage(page);
  const siteHeader = new SiteHeader(page);

  await loginPage.goto();
  await loginPage.signIn(email, password);

  await expect(siteHeader.signedInGreeting('Demo')).toBeVisible();
});
