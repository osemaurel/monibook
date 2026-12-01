/** Id of the element that scrolls the page content on large screens (the window scrolls on phones). */
export const PAGE_SCROLL_ID = "page-scroll";

/** Back to the top of the page, whichever element scrolls it. */
export function scrollPageToTop() {
  document.getElementById(PAGE_SCROLL_ID)?.scrollTo({ top: 0 });
  window.scrollTo({ top: 0 });
}
