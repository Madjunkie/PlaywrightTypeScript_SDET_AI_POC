import { Page, Locator } from '@playwright/test';
import { PlaywrightActions } from '../utils/actions/PlaywrightActions';

export class MyAccountPage {
    private readonly page: Page;
    private readonly actions: PlaywrightActions;

    // Locators
    private readonly lblMyAccount: Locator;

    constructor(page: Page) {
        this.page = page;
        this.actions = new PlaywrightActions(page);

        // Initialize locators with CSS selectors
        this.lblMyAccount = page.locator('#content').getByRole('heading', { name: 'My Account' });
    }

    /**
     * Verifies the My Account page is displayed
     * @returns Promise<boolean> - true if the My Account page is displayed
     */
    async isMyAccountPageExists(): Promise<boolean> {
        try {
            await this.actions.waitForLocator(this.lblMyAccount, { state: 'visible', timeout: 5000 });
            return true;
        } catch (error) {
            console.log(`Error checking My Account page: ${error}`);
            return false;
        }
    }
}
