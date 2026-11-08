/**
 * Test Case: PlaywrightActions reusable interaction wrappers validation
 *
 * Tags: @master @sanity @web
 *
 * Validates the generic browser interaction wrappers from utils/actions/PlaywrightActions.ts
 * against a controlled sandbox page (no application or network dependency).
 */

import { Locator, Page } from '@playwright/test';
import { test, expect } from '../../fixtures/pageFixtures';

test.use({ hasTouch: true });

const SANDBOX_HTML = `<!DOCTYPE html>
<html lang="en">
<head><title>PlaywrightActions Sandbox</title></head>
<body>
  <h1 id="heading">PlaywrightActions Sandbox</h1>

  <input id="username" type="text" placeholder="Username" />
  <textarea id="bio" placeholder="Bio"></textarea>

  <button id="click-btn" type="button">Click me</button>
  <button id="dblclick-btn" type="button">Double click me</button>
  <button id="dispatch-btn" type="button">Dispatch only</button>

  <input id="terms" type="checkbox" />
  <select id="country">
    <option value="">Choose</option>
    <option value="us">United States</option>
    <option value="in">India</option>
  </select>

  <input id="upload" type="file" multiple />
  <input id="selectable" type="text" value="Select this text" />

  <div id="hover-box">Hover me</div>
  <div id="mouse-area">Mouse area</div>

  <div id="draggable" draggable="true">Drag me</div>
  <div id="drop-zone">Drop here</div>

  <script>
    window.__events = [];
    const log = (name) => window.__events.push(name);

    document.getElementById('click-btn').addEventListener('click', () => log('click'));
    document.getElementById('dblclick-btn').addEventListener('dblclick', () => log('dblclick'));
    document.getElementById('dispatch-btn').addEventListener('click', () => log('dispatch-click'));
    document.getElementById('terms').addEventListener('change', (e) => log('terms:' + e.target.checked));
    document.getElementById('country').addEventListener('change', (e) => log('country:' + e.target.value));
    document.getElementById('hover-box').addEventListener('mouseenter', () => log('hover'));
    document.getElementById('mouse-area').addEventListener('mousedown', () => log('mouse-down'));
    document.getElementById('mouse-area').addEventListener('mouseup', () => log('mouse-up'));
    document.getElementById('mouse-area').addEventListener('wheel', (e) => {
      e.preventDefault();
      log('wheel:' + e.deltaY);
    }, { passive: false });
    document.addEventListener('keydown', (e) => log('keydown:' + e.key));
    document.addEventListener('keyup', (e) => log('keyup:' + e.key));
    document.getElementById('draggable').addEventListener('dragstart', () => log('dragstart'));
    document.getElementById('drop-zone').addEventListener('dragover', (e) => e.preventDefault());
    document.getElementById('drop-zone').addEventListener('drop', (e) => {
      e.preventDefault();
      log('drop');
    });
  </script>
</body>
</html>`;

const readEvents = (page: Page): Promise<string[]> =>
    page.evaluate(() => (window as unknown as { __events: string[] }).__events);

const centerOf = async (locator: Locator): Promise<{ x: number; y: number }> => {
    const box = await locator.boundingBox();
    if (!box) {
        throw new Error('Element is not visible; bounding box unavailable');
    }
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

test.describe('PlaywrightActions wrappers validation', () => {

    test.beforeEach(async ({ page }) => {
        await page.setContent(SANDBOX_HTML);
    });

    test('Locator interaction wrappers test @master @sanity @web', async ({ page, actions }) => {
        const usernameInput = page.locator('#username');
        const termsCheckbox = page.locator('#terms');
        const countrySelect = page.locator('#country');
        const hoverBox = page.locator('#hover-box');
        const selectableInput = page.locator('#selectable');
        const clickButton = page.locator('#click-btn');
        const dblClickButton = page.locator('#dblclick-btn');
        const dispatchButton = page.locator('#dispatch-btn');
        const heading = page.locator('#heading');

        await actions.fill(usernameInput, 'madhu');
        await expect(usernameInput).toHaveValue('madhu');

        await actions.clear(usernameInput);
        await expect(usernameInput).toHaveValue('');

        await actions.pressSequentially(usernameInput, 'sdet');
        await expect(usernameInput).toHaveValue('sdet');

        await actions.press(usernameInput, 'Enter');
        expect(await readEvents(page)).toContain('keydown:Enter');

        await actions.check(termsCheckbox);
        await expect(termsCheckbox).toBeChecked();

        await actions.uncheck(termsCheckbox);
        await expect(termsCheckbox).not.toBeChecked();

        await actions.setChecked(termsCheckbox, true);
        await expect(termsCheckbox).toBeChecked();

        expect(await actions.selectOption(countrySelect, 'in')).toEqual(['in']);
        await expect(countrySelect).toHaveValue('in');

        await actions.hover(hoverBox);
        expect(await readEvents(page)).toContain('hover');

        await actions.focus(usernameInput);
        await expect(usernameInput).toBeFocused();

        await actions.blur(usernameInput);
        await expect(usernameInput).not.toBeFocused();

        await actions.scrollIntoViewIfNeeded(heading);
        await expect(heading).toBeVisible();

        await actions.selectText(selectableInput);
        const selection = await selectableInput.evaluate((el) => {
            const input = el as HTMLInputElement;
            return { start: input.selectionStart, end: input.selectionEnd, length: input.value.length };
        });
        expect(selection.start).toBe(0);
        expect(selection.end).toBe(selection.length);

        await actions.doubleClick(dblClickButton);
        expect(await readEvents(page)).toContain('dblclick');

        await actions.tap(clickButton);
        expect(await readEvents(page)).toContain('click');

        await actions.dispatchEvent(dispatchButton, 'click');
        expect(await readEvents(page)).toContain('dispatch-click');
    });

    test('Keyboard wrapper test @master @sanity @web', async ({ page, actions }) => {
        const usernameInput = page.locator('#username');

        await actions.focus(usernameInput);

        await actions.keyboardType('ab', { delay: 10 });
        await expect(usernameInput).toHaveValue('ab');

        await actions.keyboardPress('ArrowLeft');
        await actions.keyboardInsertText('CD');
        await expect(usernameInput).toHaveValue('aCDb');

        await actions.keyboardDown('Shift');
        await actions.keyboardUp('Shift');

        const events = await readEvents(page);
        expect(events).toContain('keydown:Shift');
        expect(events).toContain('keyup:Shift');
    });

    test('Mouse wrapper test @master @sanity @web', async ({ page, actions }) => {
        const clickButton = page.locator('#click-btn');
        const dblClickButton = page.locator('#dblclick-btn');
        const mouseArea = page.locator('#mouse-area');

        const mouseAreaCenter = await centerOf(mouseArea);
        await actions.mouseMove(mouseAreaCenter.x, mouseAreaCenter.y);
        await actions.mouseDown();
        await actions.mouseUp();
        expect(await readEvents(page)).toContain('mouse-down');
        expect(await readEvents(page)).toContain('mouse-up');

        const clickCenter = await centerOf(clickButton);
        await actions.mouseClick(clickCenter.x, clickCenter.y);
        expect(await readEvents(page)).toContain('click');

        const dblClickCenter = await centerOf(dblClickButton);
        await actions.mouseDoubleClick(dblClickCenter.x, dblClickCenter.y);
        expect(await readEvents(page)).toContain('dblclick');

        await actions.mouseMove(mouseAreaCenter.x, mouseAreaCenter.y);
        await actions.mouseWheel(0, 120);
        expect(await readEvents(page)).toContain('wheel:120');
    });

    test('Drag-and-drop and file upload wrapper test @master @sanity @web', async ({ page, actions }) => {
        const draggable = page.locator('#draggable');
        const dropZone = page.locator('#drop-zone');
        const uploadInput = page.locator('#upload');

        await actions.dragTo(draggable, dropZone);
        await expect.poll(async () => readEvents(page)).toEqual(expect.arrayContaining(['dragstart', 'drop']));

        await actions.setInputFiles(uploadInput, {
            name: 'actions-sandbox.txt',
            mimeType: 'text/plain',
            buffer: Buffer.from('PlaywrightActions file upload validation'),
        });
        const uploadedFile = await uploadInput.evaluate((el) => {
            const file = (el as HTMLInputElement).files?.item(0);
            return file ? { name: file.name, type: file.type } : null;
        });
        expect(uploadedFile).not.toBeNull();
        expect(uploadedFile?.name).toBe('actions-sandbox.txt');
        expect(uploadedFile?.type).toBe('text/plain');
    });

    test('Navigation and synchronization wrapper test @master @sanity @web', async ({ page, actions }) => {
        const heading = page.locator('h1');

        await actions.navigateTo('data:text/html,<h1>First page</h1>');
        await actions.waitForLoadState('load');
        await actions.waitForURL(/First/);
        await expect(heading).toHaveText('First page');

        await actions.navigateTo('data:text/html,<h1>Second page</h1>');
        await expect(heading).toHaveText('Second page');

        await actions.goBack();
        await expect(heading).toHaveText('First page');

        await actions.goForward();
        await expect(heading).toHaveText('Second page');

        await actions.reloadPage();
        await expect(heading).toHaveText('Second page');

        const asyncLocator = page.locator('#async-heading');
        await page.evaluate(() => {
            setTimeout(() => {
                const asyncHeading = document.createElement('h2');
                asyncHeading.id = 'async-heading';
                asyncHeading.textContent = 'Added asynchronously';
                document.body.appendChild(asyncHeading);
            }, 50);
        });
        await actions.waitForLocator(asyncLocator, { state: 'attached' });
        await expect(asyncLocator).toHaveText('Added asynchronously');

        const handle = await actions.waitForSelector('#async-heading');
        expect(handle).not.toBeNull();

        const functionHandle = await actions.waitForFunction(() => document.querySelectorAll('h2').length === 1);
        expect(functionHandle).not.toBeNull();

        await actions.waitForTimeout(50);
    });
});
