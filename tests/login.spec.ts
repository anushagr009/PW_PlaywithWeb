import { expect, test } from '@playwright/test';
import { LoginPage } from '../pages/login.page';

test('login page displays the sign-in form', async ({ page }) => {
  const loginPage = new LoginPage(page);
  await loginPage.goto();

  await expect(loginPage.heading).toBeVisible();
  await expect(loginPage.emailInput).toBeVisible();
  await expect(loginPage.passwordInput).toBeVisible();
});

