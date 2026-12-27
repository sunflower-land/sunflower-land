export type ChatState = {
  mode: "idle" | "walking" | "activity" | "chat";
  /** Set while it's in a chat, or walking over to one. */
  chatWith?: string;
};

/**
 * Whether a farm hand can be held for someone to walk over and chat: it's
 * standing about or busy with a task, and isn't already part of a chat (a
 * farm hand on a breather on its way to one reads `idle`).
 */
export const canJoinChat = (hand: ChatState) =>
  (hand.mode === "idle" || hand.mode === "activity") && !hand.chatWith;
