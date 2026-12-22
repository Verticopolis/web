import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ file: null as string | null }));
vi.mock("./towerFileName", () => ({ currentFileName: () => m.file }));

import { saveAsRenaming } from "./saveAsName";

function game(towerName: string | undefined) {
  const app = {
    name: towerName,
    enginePort: { towerName: () => app.name },
    editor: { renameTower: vi.fn((name: string) => void (app.name = name)) },
  };
  return app;
}

beforeEach(() => {
  m.file = null;
});

describe("Save As renames a tower named for its file (#2751)", () => {
  it("renames the tower before the save, so the new file holds the new name", async () => {
    m.file = "Tower One";
    const app = game("Tower One");
    const save = vi.fn(async () => app.name);
    await expect(saveAsRenaming(app, "  Plain   Name ", save)).resolves.toBe("Plain Name");
    expect(app.editor.renameTower).toHaveBeenCalledOnce();
    expect(app.name).toBe("Plain Name");
  });

  it("keeps a tower named apart from its file as it is", async () => {
    m.file = "Saved copy";
    const app = game("Tower One");
    await saveAsRenaming(app, "Plain Name", async () => "ok");
    expect(app.editor.renameTower).not.toHaveBeenCalled();
    expect(app.name).toBe("Tower One");
  });

  it("leaves the name alone for a tower with no file yet, and for the same name", async () => {
    const app = game("Tower One");
    await saveAsRenaming(app, "Plain Name", async () => "ok");
    m.file = "Tower One";
    await saveAsRenaming(app, "Tower One", async () => "ok");
    expect(app.editor.renameTower).not.toHaveBeenCalled();
  });

  it("puts the old name back when the save fails, and passes the failure on", async () => {
    m.file = "Tower One";
    const app = game("Tower One");
    const err = new Error("name taken");
    await expect(
      saveAsRenaming(app, "Plain Name", async () => {
        throw err;
      }),
    ).rejects.toBe(err);
    expect(app.editor.renameTower.mock.calls).toEqual([["Plain Name"], ["Tower One"]]);
    expect(app.name).toBe("Tower One");
  });
});
