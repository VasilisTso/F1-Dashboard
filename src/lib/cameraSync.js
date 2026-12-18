// Shared camera position for viewers that should move together (Garage compare mode).
// Plain JS so pages can create one without loading three.js.
// A viewer publishes its camera position when it moves; every other viewer copies it.
// A viewer that mounts later (a second car, or a new era model) starts from the last position.
export function createCameraSync() {
  let last = null;
  const listeners = new Set();
  return {
    get last() {
      return last;
    },
    publish(position, from) {
      last = position;
      for (const fn of listeners) if (fn !== from) fn(position);
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}
