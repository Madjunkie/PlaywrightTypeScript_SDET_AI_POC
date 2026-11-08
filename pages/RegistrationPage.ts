import { Page, Locator } from '@playwright/test';
import { PlaywrightActions } from '../utils/actions/PlaywrightActions';
import { AccountSuccessPage } from './AccountSuccessPage';

export class RegistrationPage {
    private readonly page: Page;
    private readonly actions: PlaywrightActions;

    // Locators
    private readonly txtFirstName: Locator;
    private readonly txtLastName: Locator;
    private readonly txtEmail: Locator;
    private readonly txtTelephone: Locator;
    private readonly txtPassword: Locator;
    private readonly txtPasswordConfirm: Locator;
    private readonly chkPrivacyPolicy: Locator;
    private readonly btnContinue: Locator;
    private readonly lblRegisterAccount: Locator;

    constructor(page: Page) {
        this.page = page;
        this.actions = new PlaywrightActions(page);

        // Initialize locators with CSS selectors
        this.txtFirstName = page.locator('#input-firstname');
        this.txtLastName = page.locator('#input-lastname');
        this.txtEmail = page.locator('#input-email');
        this.txtTelephone = page.locator('#input-telephone');
        this.txtPassword = page.locator('#input-password');
        this.txtPasswordConfirm = page.locator('#input-confirm');
        this.chkPrivacyPolicy = page.locator('input[name="agree"]');
        this.btnContinue = page.locator('#content input[type="submit"][value="Continue"]');
        this.lblRegisterAccount = page.locator('#content').getByRole('heading', { name: 'Register Account' });
    }

    /**
     * Completes the registration form with the customer details, accepts the privacy policy and submits it
     * @param customer - Customer registration details
     * @returns Promise<AccountSuccessPage> - Instance of the account success page
     */
    async completeRegistration(customer: {
        firstName: string;
        lastName: string;
        email: string;
        telephone: string;
        password: string;
    }): Promise<AccountSuccessPage> {
        try {
            await this.actions.fill(this.txtFirstName, customer.firstName);
            await this.actions.fill(this.txtLastName, customer.lastName);
            await this.actions.fill(this.txtEmail, customer.email);
            await this.actions.fill(this.txtTelephone, customer.telephone);
            await this.actions.fill(this.txtPassword, customer.password);
            await this.actions.fill(this.txtPasswordConfirm, customer.password);
            await this.actions.check(this.chkPrivacyPolicy);
            await this.actions.click(this.btnContinue);
            return new AccountSuccessPage(this.page);
        } catch (error) {
            console.log(`Error completing registration: ${error}`);
            throw error;
        }
    }

    /**
     * Verifies the registration page is displayed
     * @returns Promise<boolean> - true if the registration page is displayed
     */
    async isRegistrationPageExists(): Promise<boolean> {
        try {
            await this.actions.waitForLocator(this.lblRegisterAccount, { state: 'visible', timeout: 5000 });
            return true;
        } catch (error) {
            console.log(`Error checking registration page: ${error}`);
            return false;
        }
    }
}
