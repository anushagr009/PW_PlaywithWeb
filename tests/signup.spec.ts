import { expect, test } from '@playwright/test';
import { LoginPage } from '../pages/login.page';
import { RegisterPage } from '../pages/register.page';
import { SiteHeader } from '../pages/site-header.component';

test.use({ screenshot: 'off', trace: 'off', video: 'off' });

test('a new user can sign up and then sign in', async ({ page }) => {
  const firstName = 'Playwright';
  const lastName = 'Learner';
  const email = `playwright.${Date.now()}@example.com`;
  const password = 'Playwright123!';

  const loginPage = new LoginPage(page);
  const registerPage = new RegisterPage(page);
  const siteHeader = new SiteHeader(page);

  await loginPage.goto();
  await loginPage.openRegistration();

  await expect(registerPage.heading).toBeVisible();
  await expect(registerPage.signupNote).toHaveText(
    'This is a practice store: any made-up name, email and password will work. Nothing is sent anywhere.',
  );

  await registerPage.register(firstName, lastName, email, password, 'IN');
  await expect(registerPage.welcomeMessage).toHaveText(
    `Account created! Welcome, ${firstName}.`,
  );

  await registerPage.signInLink.click();
  await loginPage.signIn(email, password);

  await expect(siteHeader.signedInGreeting(firstName)).toBeVisible();
});
