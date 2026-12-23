// happy-dom reports `navigator.webdriver` as true. The tests stand in for a
// person's browser, which the counting rules (`countRules.ts`) count, so the
// test page reads as one; a test of the automated-browser rule sets it back.
Object.defineProperty(navigator, "webdriver", { value: false, configurable: true });
