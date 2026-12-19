// Looping effects run only while seen (DESIGN.md › Motion › Cost rules): the action marks its
// node `data-paused` while it is off screen or the tab is hidden; CSS pauses the loops under it.
export const pauseOffscreen = (node: Element) => {
  let visible = false;
  const update = () => {
    if (visible && !document.hidden) node.removeAttribute("data-paused");
    else node.setAttribute("data-paused", "");
  };
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    update();
  });
  update();
  observer.observe(node);
  document.addEventListener("visibilitychange", update);
  return {
    destroy: () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", update);
    }
  };
};
