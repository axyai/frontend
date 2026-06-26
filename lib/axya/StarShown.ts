/* Whether the star beside an open chat's title shows pressed. The sidebar's list is the truth for a chat it holds (`listed`); for a chat it does not hold (a project's chat the reader has not joined), what the reader pressed on this page counts for the chat it was pressed on, and otherwise what the server said of the chat (`initial`). A press never carries over to another chat, and the server's answer is followed whenever it arrives. */
export function starShown(listed: boolean | null, pressedHere: { chatId: string; starred: boolean } | null, chatId: string, initial: boolean): boolean {
  if (listed !== null) return listed;
  if (pressedHere && pressedHere.chatId === chatId) return pressedHere.starred;
  return initial;
}
