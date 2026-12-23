# How windows and buttons behave

Every window, box and bar in the web game follows these rules: the ones it
draws from `@verticopolis/components` and the ones it draws itself
(`src/ui/`). The rules set steps and behavior only: the Windows 95 look
(bevels, the bold default button, the navy title bar, the gray face) stays as
the components' design system describes it. The same standard lives in the
components repository as `docs/ux-standard.md`; keep the two in step.

## 1. Button order

- **The way out goes first, on the left. The go-ahead goes last, on the
  right.** "No thanks, OK", "Later, Update now", "Cancel, Delete",
  "Cancel, OK". The way out is the button that changes nothing.
- Any other choice sits between the two: "Cancel, Keep Both, Replace".
- The row stays right-aligned. The bold default ring goes on the button the
  window starts on: the go-ahead, or the way out when the window starts
  there (section 6). The emergency offer starts on Decline, so Decline wears
  the ring there.
- **The page's code holds the buttons in that order.** Never reorder them
  with CSS alone (`order`, `row-reverse`, floats), so the Tab key and a
  screen reader meet them in the order the eye does.
- When the buttons can't sit side by side, they stack in the same order:
  the way out above, the go-ahead below. The file window's Cancel sits
  beside the name and Open or Save under it, for this reason.
- This doesn't cover a window with one button (OK, Close), toolbars, or the
  ✕ in a title bar.

## 2. Words on buttons

- A button says what it does: Delete, Save, Update now, Play, Apply.
- A label is a word or two on one line. A name, which can be any length,
  goes in the message above the buttons: "Keep Both", never
  "Save as "Harbor Point (2)"".
- OK only when nothing better fits, or for a question with no other verb
  (such as whether to record usage counts).
- The way out is:
  - **Cancel** when the player started something and is backing out of it;
  - **Later** when the game will offer it again;
  - **No thanks** when the player turns down an offer.

## 3. A bar or a window

- Something the game asks that the player didn't start goes in a **small
  box at the bottom**: the game keeps running behind it, it covers no button
  the player needs, and it doesn't take the keyboard.
- Something the player started, or that must be answered before anything
  else, goes in a **window**.
- One question at a time, and never in the middle of a decision (while a
  window is open, a build is being dragged, or a file is being saved).

## 4. Closing

- The ✕, Escape and the way out all leave everything as it was.
- On the update message, ✕ means Later.
- A tap or click outside may close a window, unless something typed or
  changed would be lost.

## 5. Touch

- On a touchscreen, window buttons are at least **44 px tall**, with at
  least **8 px** between them.
- A small ✕ keeps its look as long as its tap area is 44 px.
- Hover colors only on devices that hover (`@media (hover: hover)`).
- A go-ahead never opens under the finger that just opened the window.

## 6. Keyboard and screen readers

- A window takes the keyboard when it opens, and gives it back to the
  button or control that opened it when it closes.
- **Starting focus:** a window starts on its first control, or on the
  choice the game expects. When the go-ahead deletes something or can't be
  undone, it starts on the way out. A button's place in the row never decides
  where focus starts: say it (`autofocus`, or focus it after opening). A
  message box that names no button starts on its bold one.
- The focus outline is always visible.
- Every window has a title that is read out (`aria-labelledby`), and the ✕
  is called "Close".

## 7. Phone width

- Works at **320 px** wide with no sideways scrolling, and with text at twice
  the size.
- A long window scrolls inside itself, and its buttons can always be
  reached.
