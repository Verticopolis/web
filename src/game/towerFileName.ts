import { fileSpace } from "../storage/fileSpace";
import { linkedFolder } from "../storage/linkedFolder";
import { TOWER_FILE_ATTR } from "../ui/desk/deskGlue";
import { currentFileId, currentLinkedFile, onCurrentFileChange } from "./currentFile";

/** The name of the file the live tower is, in My Towers or the linked
 *  folder, or null while it has none. */
export function currentFileName(): string | null {
  const id = currentFileId();
  if (id !== null) return fileSpace.get(id)?.name ?? null;
  const linked = currentLinkedFile();
  return linked === null ? null : (linkedFolder.find(linked)?.name ?? linked.slice(0, linked.lastIndexOf(".")));
}

let wired = false;

/** Put that name on the page's body, where the desk's tower window takes its
 *  title from, and keep it there as Save As, Open, a rename or a new tower
 *  changes the file (#2726). Once a page. */
export function wireTowerFileName(doc: Document = document): void {
  if (wired) return;
  wired = true;
  const show = () => {
    const name = currentFileName();
    if (name === doc.body.getAttribute(TOWER_FILE_ATTR)) return;
    if (name) doc.body.setAttribute(TOWER_FILE_ATTR, name);
    else doc.body.removeAttribute(TOWER_FILE_ATTR);
  };
  onCurrentFileChange(show);
  fileSpace.onChange(show);
  linkedFolder.onChange(show);
  show();
}
