// Без SDK: подключается и из панели, и из окна-подсказки, и из фоновой страницы.
export const UNLOCK_CHANNEL = "com.fire-extension/audio-unlock";
export const UNLOCK_MODAL_ID = "com.fire-extension/unlock-modal";

// type: "unlock" (был клик, можно включать звук) или "dismiss" (закрыть подсказку).
export function signalUnlock(type = "unlock") {
  try {
    const bc = new BroadcastChannel(UNLOCK_CHANNEL);
    bc.postMessage({ type });
    bc.close();
  } catch (_) {}
}
