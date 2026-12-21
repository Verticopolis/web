import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  files: new Map<string, { name: string }>(),
  linked: new Map<string, { name: string }>(),
  fileListeners: new Set<() => void>(),
  linkedListeners: new Set<() => void>(),
}));

vi.mock("../storage/fileSpace", () => ({
  fileSpace: {
    get: (id: string) => m.files.get(id),
    onChange: (fn: () => void) => (m.fileListeners.add(fn), () => m.fileListeners.delete(fn)),
  },
}));
vi.mock("../storage/linkedFolder", () => ({
  linkedFolder: {
    find: (id: string) => m.linked.get(id),
    onChange: (fn: () => void) => (m.linkedListeners.add(fn), () => m.linkedListeners.delete(fn)),
  },
}));

import { forgetCurrentFile, setCurrentFile, setCurrentLinkedFile } from "./currentFile";
import { TOWER_FILE_ATTR } from "../ui/desk/deskGlue";
import { currentFileName, wireTowerFileName } from "./towerFileName";

const shown = () => document.body.getAttribute(TOWER_FILE_ATTR);

beforeEach(() => {
  m.files.clear();
  m.linked.clear();
  forgetCurrentFile();
  wireTowerFileName(document);
});

describe("the open tower's file name on the page (#2726)", () => {
  it("follows Save As to the new file, so the desk's title names the file Save writes", () => {
    m.files.set("one", { name: "Tower One" });
    setCurrentFile("one");
    expect(shown()).toBe("Tower One");
    m.files.set("plain", { name: "Plain Name" });
    setCurrentFile("plain");
    expect(shown()).toBe("Plain Name");
    expect(currentFileName()).toBe("Plain Name");
  });

  it("follows a rename of the open file in My Towers", () => {
    m.files.set("one", { name: "Tower One" });
    setCurrentFile("one");
    m.files.set("one", { name: "Renamed" });
    for (const fn of m.fileListeners) fn();
    expect(shown()).toBe("Renamed");
  });

  it("follows a change in the linked folder, such as the open file renamed there", () => {
    setCurrentLinkedFile("Lobby.vctower");
    expect(shown()).toBe("Lobby");
    m.linked.set("Lobby.vctower", { name: "Lobby Renamed" });
    for (const fn of m.linkedListeners) fn();
    expect(shown()).toBe("Lobby Renamed");
  });

  it("names a linked folder's file, and clears when the tower has no file", () => {
    m.linked.set("Lobby.vctower", { name: "Lobby" });
    setCurrentLinkedFile("Lobby.vctower");
    expect(shown()).toBe("Lobby");
    forgetCurrentFile();
    expect(shown()).toBeNull();
    expect(currentFileName()).toBeNull();
  });
});
