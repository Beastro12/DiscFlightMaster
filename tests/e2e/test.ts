import { test as base } from "@playwright/test";

/** A graphics chip that costs nothing: everything is set up and translated as always, only the drawing is left out. */
export const noDrawing = () => {
  const chip = WebGL2RenderingContext.prototype;
  chip.drawElements = chip.drawArrays = chip.drawElementsInstanced = chip.drawArraysInstanced = () => {};
};

/**
 * GitHub's machines have no graphics chip. There the processor draws the field, 76,000 blades of grass in every picture,
 * and fewer dots do not make it quicker. That took most of the time of every test, and one after the other ran out of it.
 * So a test draws the field only when it looks at it: `test.use({ drawn: true })`.
 */
export const test = base.extend<{ drawn: boolean; chip: undefined }>({
  drawn: [false, { option: true }],
  // for the page of the test and for every other one it opens
  chip: [
    async ({ browser, drawn }, use) => {
      const open = browser.newContext;
      browser.newContext = async (options) => {
        const context = await open.call(browser, options);
        if (!drawn) {
          await context.addInitScript(noDrawing);
          // the large photographs come only where a picture is quick, and now every picture is
          await context.route(/field\/[\w-]+\.ktx2$/, (route) => route.abort());
        }
        return context;
      };
      await use(undefined);
      browser.newContext = open;
    },
    { auto: true },
  ],
});
