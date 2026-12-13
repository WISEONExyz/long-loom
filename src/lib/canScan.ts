// Scan is phone-only: a touch screen and a camera API. Never on desktop.
export function canScan(): boolean {
  return typeof window !== "undefined" && matchMedia("(pointer: coarse)").matches && !!navigator.mediaDevices?.getUserMedia;
}
export const noopSubscribe = () => () => {};
