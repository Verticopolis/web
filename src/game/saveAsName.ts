import { cleanFileName } from "../storage/fileNames";
import { currentFileName } from "./towerFileName";

/** What Save As needs of the game to rename the tower. */
export interface SaveAsNamer {
  readonly enginePort: { towerName(): string | undefined };
  readonly editor: { renameTower(name: string): void };
}

/** Save As under a new name. When the tower's name was its file's name, the
 *  tower takes the new name too, so the status bar and the Bulletin follow
 *  the file (#2751); a tower named apart from its file keeps its own name.
 *  The rename comes first, so the new file holds the new name, and a save
 *  that fails puts the old name back. Answers what `save` answers. */
export async function saveAsRenaming<T>(app: SaveAsNamer, name: string, save: () => Promise<T>): Promise<T> {
  const before = app.enginePort.towerName() ?? "";
  const file = currentFileName();
  const next = cleanFileName(name);
  const follows = file !== null && next !== "" && cleanFileName(before) === file && next !== file;
  if (follows) app.editor.renameTower(next);
  try {
    return await save();
  } catch (err) {
    if (follows) app.editor.renameTower(before);
    throw err;
  }
}
