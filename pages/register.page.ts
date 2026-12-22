import type { Locator, Page } from '@playwright/test';

export class RegisterPage {
  readonly heading: Locator;
  readonly signupNote: Locator;
  readonly firstNameInput: Locator;
  readonly lastNameInput: Locator;
  readonly emailInput: Locator;
  readonly passwordInput: Locator;
  readonly confirmPasswordInput: Locator;
  readonly countrySelect: Locator;
  readonly termsCheckbox: Locator;
  readonly createAccountButton: Locator;
  readonly welcomeMessage: Locator;
  readonly signInLink: Locator;

  constructor(private readonly page: Page) {
    this.heading = page.getByRole('heading', { name: 'Create your account' });
    this.signupNote = page.getByTestId('signup-note');
    this.firstNameInput = page.getByLabel('First name');
    this.lastNameInput = page.getByLabel('Last name');
    this.emailInput = page.getByRole('textbox', { name: 'Email' });
    this.passwordInput = page.getByLabel('Password', { exact: true });
    this.confirmPasswordInput = page.getByLabel('Confirm password');
    this.countrySelect = page.getByLabel('Country');
    this.termsCheckbox = page.getByRole('checkbox', {
      name: /I agree to the Terms & privacy/,
    });
    this.createAccountButton = page.getByRole('button', { name: 'Create account' });
    this.welcomeMessage = page.locator('#welcome');
    this.signInLink = page.locator('#register-success').getByRole('link', {
      name: 'Sign in',
    });
  }

  async register(
    firstName: string,
    lastName: string,
    email: string,
    password: string,
    country: string,
  ): Promise<void> {
    await this.firstNameInput.fill(firstName);
    await this.lastNameInput.fill(lastName);
    await this.emailInput.fill(email);
    await this.passwordInput.fill(password);
    await this.confirmPasswordInput.fill(password);
    await this.countrySelect.selectOption(country);
    await this.termsCheckbox.check();
    await this.createAccountButton.click();
  }
}
