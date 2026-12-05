export const REVEAL_CHANNEL = "com.fire-extension/reveal";
export const REVEAL_DONE_CHANNEL = "com.fire-extension/reveal-done";
export const REVEAL_ACCEPT_KEY = "com.fire-extension/accept-reveal";
export const REVEAL_MODAL_ID = "com.fire-extension/reveal-modal";

export const REVEAL_IN_MS = 900;    // плавное появление
export const REVEAL_OUT_MS = 900;   // плавное исчезновение
// Сколько держать кадр и какую подпись показать (если нужна), ведущий выбирает в панели.

// Чтобы добавить монстра: положи картинку в папку reveals/ и добавь строку.
export const REVEALS = {
  hunter: { label: "Охотник с крюком", file: "reveals/hunter.jpg" },
  view: { label: "Зал", file: "reveals/viewMain2.png" },
  view1: { label: "Покои", file: "reveals/viewPumpkin.png" },
  view2: { label: "Отражение", file: "reveals/viewMirror.png" },
  view3: { label: "Библиотека", file: "reveals/viewBook.png" },
  view4: { label: "Алтарь", file: "reveals/viewAltar.png" },
  evil1: { label: "ТыкваЧел", file: "reveals/evil1.jpg" },
  evil2: { label: "ТыкваЧелВтораяФорма", file: "reveals/evil2.jpg" },
  evil3: { label: "ТыкваЧелТретьяФорма", file: "reveals/evil3.jpg" },
  Textured: { label: "ТабличкаФрида", file: "reveals/textFrid.png" },
  Frid: { label: "Фрид", file: "reveals/frid.png" },
};