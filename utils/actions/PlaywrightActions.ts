import { Keyboard, Locator, Mouse, Page } from '@playwright/test';

// Locator interaction option types derived from the native Playwright signatures
type ClickOptions = Parameters<Locator['click']>[0];
type DoubleClickOptions = Parameters<Locator['dblclick']>[0];
type TapOptions = Parameters<Locator['tap']>[0];
type FillOptions = Parameters<Locator['fill']>[1];
type ClearOptions = Parameters<Locator['clear']>[0];
type PressSequentiallyOptions = Parameters<Locator['pressSequentially']>[1];
type CheckOptions = Parameters<Locator['check']>[0];
type UncheckOptions = Parameters<Locator['uncheck']>[0];
type SetCheckedOptions = Parameters<Locator['setChecked']>[1];
type HoverOptions = Parameters<Locator['hover']>[0];
type FocusOptions = Parameters<Locator['focus']>[0];
type BlurOptions = Parameters<Locator['blur']>[0];
type PressOptions = Parameters<Locator['press']>[1];
type SelectOptionValues = Parameters<Locator['selectOption']>[0];
type SelectOptionOptions = Parameters<Locator['selectOption']>[1];
type InputFiles = Parameters<Locator['setInputFiles']>[0];
type SetInputFilesOptions = Parameters<Locator['setInputFiles']>[1];
type DragToOptions = Parameters<Locator['dragTo']>[1];
type ScrollIntoViewIfNeededOptions = Parameters<Locator['scrollIntoViewIfNeeded']>[0];
type SelectTextOptions = Parameters<Locator['selectText']>[0];
type EventInitializer = Parameters<Locator['dispatchEvent']>[1];
type DispatchEventOptions = Parameters<Locator['dispatchEvent']>[2];

// Keyboard and mouse option types derived from the native Playwright signatures
type KeyboardPressOptions = Parameters<Keyboard['press']>[1];
type KeyboardTypeOptions = Parameters<Keyboard['type']>[1];
type MouseClickOptions = Parameters<Mouse['click']>[2];
type MouseDoubleClickOptions = Parameters<Mouse['dblclick']>[2];
type MouseMoveOptions = Parameters<Mouse['move']>[2];
type MouseDownOptions = Parameters<Mouse['down']>[0];
type MouseUpOptions = Parameters<Mouse['up']>[0];

// Navigation and synchronization types derived from the native Playwright signatures
type NavigateOptions = Parameters<Page['goto']>[1];
type ReloadOptions = Parameters<Page['reload']>[0];
type GoBackOptions = Parameters<Page['goBack']>[0];
type GoForwardOptions = Parameters<Page['goForward']>[0];
type WaitForURLTarget = Parameters<Page['waitForURL']>[0];
type WaitForURLOptions = Parameters<Page['waitForURL']>[1];
type LoadState = Parameters<Page['waitForLoadState']>[0];
type WaitForLoadStateOptions = Parameters<Page['waitForLoadState']>[1];
type WaitForLocatorOptions = Parameters<Locator['waitFor']>[0];
type WaitForSelectorOptions = Parameters<Page['waitForSelector']>[1];
type WaitForFunctionOptions = Parameters<Page['waitForFunction']>[2];

// Native return types reused by the corresponding wrappers
type NavigationResult = Awaited<ReturnType<Page['goto']>>;
type SelectorHandle = Awaited<ReturnType<Page['waitForSelector']>>;
type FunctionHandle = Awaited<ReturnType<Page['waitForFunction']>>;

/**
 * Centralized wrapper around Playwright's native browser interaction APIs.
 * Provides thin, reusable, type-safe methods so Page Objects and test specifications
 * do not call Playwright interaction APIs directly. Playwright auto-waiting,
 * actionability checks, native action options and native errors are preserved.
 */
export class PlaywrightActions {
    private readonly page: Page;

    /**
     * Creates a new instance bound to the given Playwright Page. The instance is
     * page-scoped and must not be shared across pages, contexts or workers.
     * @param page - Playwright Page used by the keyboard, mouse, navigation and synchronization wrappers
     */
    constructor(page: Page) {
        this.page = page;
    }

    // ------------------------- Locator interactions -------------------------

    /**
     * Clicks an element after waiting for it to be actionable.
     * @param locator - Target locator provided by a Page Object or test
     * @param options - Native click options (button, clickCount, delay, position, modifiers, force, timeout, trial)
     */
    async click(locator: Locator, options?: ClickOptions): Promise<void> {
        await locator.click(options);
    }

    /**
     * Double-clicks an element after waiting for it to be actionable.
     * @param locator - Target locator
     * @param options - Native double-click options
     */
    async doubleClick(locator: Locator, options?: DoubleClickOptions): Promise<void> {
        await locator.dblclick(options);
    }

    /**
     * Taps an element. Requires a browser context with touch support enabled.
     * @param locator - Target locator
     * @param options - Native tap options
     */
    async tap(locator: Locator, options?: TapOptions): Promise<void> {
        await locator.tap(options);
    }

    /**
     * Sets the value of an input, textarea or contenteditable element.
     * Prefer this over pressSequentially() when character-by-character input is not required.
     * @param locator - Target input locator
     * @param value - Value to fill in
     * @param options - Native fill options (force, timeout)
     */
    async fill(locator: Locator, value: string, options?: FillOptions): Promise<void> {
        await locator.fill(value, options);
    }

    /**
     * Clears the value of an input or textarea.
     * @param locator - Target input locator
     * @param options - Native clear options (force, timeout)
     */
    async clear(locator: Locator, options?: ClearOptions): Promise<void> {
        await locator.clear(options);
    }

    /**
     * Types text character by character, firing keyboard events for every character.
     * Use fill() when character-by-character input is not required.
     * @param locator - Target input locator
     * @param value - Text to type
     * @param options - Native options (delay between key presses, timeout)
     */
    async pressSequentially(locator: Locator, value: string, options?: PressSequentiallyOptions): Promise<void> {
        await locator.pressSequentially(value, options);
    }

    /**
     * Ensures a checkbox or radio button is checked.
     * @param locator - Checkbox or radio button locator
     * @param options - Native check options (force, position, timeout, trial)
     */
    async check(locator: Locator, options?: CheckOptions): Promise<void> {
        await locator.check(options);
    }

    /**
     * Ensures a checkbox or radio button is unchecked.
     * @param locator - Checkbox or radio button locator
     * @param options - Native uncheck options (force, position, timeout, trial)
     */
    async uncheck(locator: Locator, options?: UncheckOptions): Promise<void> {
        await locator.uncheck(options);
    }

    /**
     * Sets a checkbox or radio button to the requested state.
     * @param locator - Checkbox or radio button locator
     * @param checked - Desired checked state
     * @param options - Native options (force, position, timeout, trial)
     */
    async setChecked(locator: Locator, checked: boolean, options?: SetCheckedOptions): Promise<void> {
        await locator.setChecked(checked, options);
    }

    /**
     * Moves the mouse over the center of an element.
     * @param locator - Target locator
     * @param options - Native hover options (force, position, modifiers, timeout, trial)
     */
    async hover(locator: Locator, options?: HoverOptions): Promise<void> {
        await locator.hover(options);
    }

    /**
     * Focuses an element.
     * @param locator - Target locator
     * @param options - Native focus options (timeout)
     */
    async focus(locator: Locator, options?: FocusOptions): Promise<void> {
        await locator.focus(options);
    }

    /**
     * Removes focus from an element.
     * @param locator - Target locator
     * @param options - Native blur options (timeout)
     */
    async blur(locator: Locator, options?: BlurOptions): Promise<void> {
        await locator.blur(options);
    }

    /**
     * Presses a key or key combination on the element (locator-level keyboard action).
     * @param locator - Target locator
     * @param key - Key or combination such as 'Enter' or 'Control+a'
     * @param options - Native press options (delay, timeout)
     */
    async press(locator: Locator, key: string, options?: PressOptions): Promise<void> {
        await locator.press(key, options);
    }

    /**
     * Selects one or more options in a native HTML select element.
     * Custom (non-native) dropdowns require click-based locator interactions instead.
     * @param locator - Native select element locator
     * @param values - Option value, label, index or list of them
     * @param options - Native selectOption options (force, timeout)
     * @returns Promise<string[]> - Values of the options that were selected
     */
    async selectOption(locator: Locator, values: SelectOptionValues, options?: SelectOptionOptions): Promise<string[]> {
        return await locator.selectOption(values, options);
    }

    /**
     * Uploads one or more files to a file input. Use approved test files only.
     * @param locator - File input locator
     * @param files - File path, list of paths or file payload objects
     * @param options - Native options (noWaitAfter, timeout)
     */
    async setInputFiles(locator: Locator, files: InputFiles, options?: SetInputFilesOptions): Promise<void> {
        await locator.setInputFiles(files, options);
    }

    /**
     * Drags a source element to a target element using real user gestures.
     * @param source - Element to drag
     * @param target - Element to drop onto
     * @param options - Native drag options (sourcePosition, targetPosition, force, timeout, trial)
     */
    async dragTo(source: Locator, target: Locator, options?: DragToOptions): Promise<void> {
        await source.dragTo(target, options);
    }

    /**
     * Scrolls the element into view when needed before interacting with it.
     * @param locator - Target locator
     * @param options - Native options (timeout)
     */
    async scrollIntoViewIfNeeded(locator: Locator, options?: ScrollIntoViewIfNeededOptions): Promise<void> {
        await locator.scrollIntoViewIfNeeded(options);
    }

    /**
     * Selects all text inside the element or input.
     * @param locator - Target locator
     * @param options - Native options (force, timeout)
     */
    async selectText(locator: Locator, options?: SelectTextOptions): Promise<void> {
        await locator.selectText(options);
    }

    /**
     * Dispatches a DOM event directly on the element. Use only when a real user
     * interaction is not the appropriate mechanism or the test explicitly needs to
     * trigger a DOM event; this is not equivalent to a user click.
     * @param locator - Target locator
     * @param type - DOM event type, e.g. 'click'
     * @param eventInit - Event initialization properties
     * @param options - Native options (timeout)
     */
    async dispatchEvent(locator: Locator, type: string, eventInit?: EventInitializer, options?: DispatchEventOptions): Promise<void> {
        await locator.dispatchEvent(type, eventInit, options);
    }

    // ------------------------- Keyboard (page-level) -------------------------

    /**
     * Presses a key or key combination through the page keyboard.
     * @param key - Key or combination such as 'Enter' or 'Control+Shift+T'
     * @param options - Native options (delay between keydown and keyup)
     */
    async keyboardPress(key: string, options?: KeyboardPressOptions): Promise<void> {
        await this.page.keyboard.press(key, options);
    }

    /**
     * Types text character by character through the page keyboard. Prefer
     * keyboardInsertText() when only the resulting input matters; the native
     * Keyboard.type API does not respect modifier keys.
     * @param text - Text to type
     * @param options - Native options (delay between key presses)
     */
    async keyboardType(text: string, options?: KeyboardTypeOptions): Promise<void> {
        await this.page.keyboard.type(text, options);
    }

    /**
     * Inserts text directly through the page keyboard without emitting
     * keydown/keyup/keypress events (dispatches only the input event).
     * @param text - Text to insert
     */
    async keyboardInsertText(text: string): Promise<void> {
        await this.page.keyboard.insertText(text);
    }

    /**
     * Dispatches a keydown event and holds the key down until keyboardUp() is called.
     * @param key - Key to hold, e.g. 'Shift'
     */
    async keyboardDown(key: string): Promise<void> {
        await this.page.keyboard.down(key);
    }

    /**
     * Releases a key previously held with keyboardDown().
     * @param key - Key to release, e.g. 'Shift'
     */
    async keyboardUp(key: string): Promise<void> {
        await this.page.keyboard.up(key);
    }

    // ------------------------- Mouse (page-level) -------------------------

    /**
     * Clicks at the given viewport coordinates.
     * @param x - X coordinate
     * @param y - Y coordinate
     * @param options - Native options (button, clickCount, delay)
     */
    async mouseClick(x: number, y: number, options?: MouseClickOptions): Promise<void> {
        await this.page.mouse.click(x, y, options);
    }

    /**
     * Double-clicks at the given viewport coordinates.
     * @param x - X coordinate
     * @param y - Y coordinate
     * @param options - Native options (button, clickCount, delay)
     */
    async mouseDoubleClick(x: number, y: number, options?: MouseDoubleClickOptions): Promise<void> {
        await this.page.mouse.dblclick(x, y, options);
    }

    /**
     * Moves the mouse to the given viewport coordinates.
     * @param x - X coordinate
     * @param y - Y coordinate
     * @param options - Native options (steps)
     */
    async mouseMove(x: number, y: number, options?: MouseMoveOptions): Promise<void> {
        await this.page.mouse.move(x, y, options);
    }

    /**
     * Presses a mouse button down.
     * @param options - Native options (button, clickCount)
     */
    async mouseDown(options?: MouseDownOptions): Promise<void> {
        await this.page.mouse.down(options);
    }

    /**
     * Releases a mouse button previously pressed with mouseDown().
     * @param options - Native options (button, clickCount)
     */
    async mouseUp(options?: MouseUpOptions): Promise<void> {
        await this.page.mouse.up(options);
    }

    /**
     * Scrolls using the mouse wheel.
     * @param deltaX - Horizontal scroll delta
     * @param deltaY - Vertical scroll delta
     */
    async mouseWheel(deltaX: number, deltaY: number): Promise<void> {
        await this.page.mouse.wheel(deltaX, deltaY);
    }

    // ------------------------- Page navigation -------------------------

    /**
     * Navigates to a URL and waits for the requested load state.
     * @param url - Target URL
     * @param options - Native navigation options (referer, timeout, waitUntil)
     * @returns Promise<NavigationResult> - Main resource response, or null for non-HTTP navigations
     */
    async navigateTo(url: string, options?: NavigateOptions): Promise<NavigationResult> {
        return await this.page.goto(url, options);
    }

    /**
     * Reloads the current page.
     * @param options - Native reload options (timeout, waitUntil)
     * @returns Promise<NavigationResult> - Main resource response, or null for non-HTTP navigations
     */
    async reloadPage(options?: ReloadOptions): Promise<NavigationResult> {
        return await this.page.reload(options);
    }

    /**
     * Navigates to the previous page in history.
     * @param options - Native goBack options (timeout, waitUntil)
     * @returns Promise<NavigationResult> - Main resource response, or null for non-HTTP navigations
     */
    async goBack(options?: GoBackOptions): Promise<NavigationResult> {
        return await this.page.goBack(options);
    }

    /**
     * Navigates to the next page in history.
     * @param options - Native goForward options (timeout, waitUntil)
     * @returns Promise<NavigationResult> - Main resource response, or null for non-HTTP navigations
     */
    async goForward(options?: GoForwardOptions): Promise<NavigationResult> {
        return await this.page.goForward(options);
    }

    /**
     * Waits until the page URL matches the given condition.
     * @param url - URL string, glob, RegExp or predicate
     * @param options - Native options (timeout, waitUntil)
     */
    async waitForURL(url: WaitForURLTarget, options?: WaitForURLOptions): Promise<void> {
        await this.page.waitForURL(url, options);
    }

    /**
     * Waits for the page to reach the given load state.
     * @param state - 'load' (default), 'domcontentloaded' or 'networkidle'
     * @param options - Native options (timeout)
     */
    async waitForLoadState(state?: LoadState, options?: WaitForLoadStateOptions): Promise<void> {
        await this.page.waitForLoadState(state, options);
    }

    // ------------------------- Waiting and synchronization -------------------------

    /**
     * Waits for the locator to reach the requested state. Prefer this over fixed delays.
     * @param locator - Target locator
     * @param options - Native options (state: 'attached' | 'detached' | 'visible' | 'hidden', timeout)
     */
    async waitForLocator(locator: Locator, options?: WaitForLocatorOptions): Promise<void> {
        await locator.waitFor(options);
    }

    /**
     * Waits for a selector to satisfy the given state and returns its element handle.
     * Prefer waitForLocator() for new implementations.
     * @param selector - CSS or Playwright selector
     * @param options - Native options (state, strict, timeout)
     * @returns Promise<SelectorHandle> - Element handle, or null
     */
    async waitForSelector(selector: string, options?: WaitForSelectorOptions): Promise<SelectorHandle> {
        if (options === undefined) {
            return await this.page.waitForSelector(selector);
        }
        return await this.page.waitForSelector(selector, options);
    }

    /**
     * Waits until the page function returns a truthy value.
     * @param pageFunction - Function evaluated in the page context
     * @param arg - Optional argument passed to the page function
     * @param options - Native options (polling, timeout)
     * @returns Promise<FunctionHandle> - Handle to the truthy result
     */
    async waitForFunction(
        pageFunction: Parameters<Page['waitForFunction']>[0],
        arg?: Parameters<Page['waitForFunction']>[1],
        options?: WaitForFunctionOptions
    ): Promise<FunctionHandle> {
        return await this.page.waitForFunction(pageFunction, arg, options);
    }

    /**
     * Pauses execution for a fixed duration. Only for explicitly justified cases;
     * do not use as a default synchronization strategy - prefer locator or page waits.
     * @param timeout - Delay in milliseconds
     */
    async waitForTimeout(timeout: number): Promise<void> {
        await this.page.waitForTimeout(timeout);
    }
}
