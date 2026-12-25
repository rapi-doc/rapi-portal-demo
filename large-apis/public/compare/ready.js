// When an API page shows its first operation, and when RapiDoc is ready to use in it. One definition for the
// comparison page (components/Compare.astro), which calls it on each frame, and for scripts/measure.mjs.
// Times are in milliseconds since the page's own navigation started; `ready` stays null without JavaScript.
globalThis.watchApiPage = (page, { onChange = () => {}, isCurrent = () => true } = {}) => {
  const times = { content: null, ready: null };
  const check = () => {
    if (!isCurrent()) return;
    const element = page.document.querySelector("rapi-doc");
    const operation = element?.shadowRoot?.querySelector(".expanded-endpoint-body");
    if (times.content === null && operation) {
      // The pre-rendered content is hidden until its styles are there
      const visible = page.getComputedStyle(operation).visibility === "visible";
      if (visible && operation.getClientRects().length) {
        times.content = page.performance.now();
        onChange(times);
      }
    }
    // While it loads, RapiDoc has a placeholder in place of the spec
    const spec = element?.resolvedSpec;
    if (times.content !== null && spec?.tags && !spec.isSpecLoading) {
      times.ready = page.performance.now();
      onChange(times);
      return;
    }
    requestAnimationFrame(check);
  };
  check();
  return times;
};
