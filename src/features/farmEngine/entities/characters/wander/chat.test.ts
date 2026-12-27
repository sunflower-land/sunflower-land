import { describe, expect, it } from "vite-plus/test";
import { canJoinChat } from "./chat";

describe("canJoinChat", () => {
  it("lets a farm hand standing about join", () => {
    expect(canJoinChat({ mode: "idle" })).toBe(true);
  });

  it("lets a farm hand busy with a task join", () => {
    expect(canJoinChat({ mode: "activity" })).toBe(true);
  });

  it("keeps out a farm hand walking", () => {
    expect(canJoinChat({ mode: "walking" })).toBe(false);
  });

  it("keeps out a farm hand already chatting", () => {
    expect(canJoinChat({ mode: "chat", chatWith: "b" })).toBe(false);
  });

  it("keeps out a farm hand on a breather on its way to a chat", () => {
    // Its mode reads idle mid-walk, but it's already holding a partner.
    expect(canJoinChat({ mode: "idle", chatWith: "b" })).toBe(false);
  });
});
