import { useRef, useState } from "preact/hooks";
import { type Backup as File, fromFile, inWords, putBack, toFile } from "../state/backup";
import { readText } from "../state/saved";
import { download } from "./download";

/** All of it to one file, and back. */
export function Backup() {
  const [found, setFound] = useState<File | null>(null);
  const [says, setSays] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const day = () => new Date().toISOString().slice(0, 10);
  const open = async (file: globalThis.File | undefined) => {
    if (!file) return;
    const read = file.size < 5_000_000 ? fromFile(await file.text()) : null;
    setFound(read);
    setSays(read ? "" : "That is not a file saved here.");
  };
  return (
    <section class="backup" aria-label="Your data">
      <p>
        <b>Your data</b> stays in this browser. Some browsers delete it after a week without a visit. A file
        keeps it, also for another phone.
      </p>
      {found ? (
        <>
          <p>
            In the file{found.saved && ` of ${found.saved}`}: {inWords((key) => found.data[key])}. It replaces
            what is here: {inWords(readText)}.
          </p>
          <div class="row">
            <button
              type="button"
              onClick={() => {
                if (putBack(found)) location.reload();
                else setSays("The browser refused. Nothing was changed.");
              }}
            >
              Replace
            </button>
            <button type="button" onClick={() => setFound(null)}>
              Cancel
            </button>
          </div>
        </>
      ) : (
        <div class="row">
          <button
            type="button"
            onClick={() => {
              const name = `discflightmaster-${day()}.json`;
              download(name, toFile(day()), "application/json");
              setSays(`Saved as ${name}, in your downloads.`);
            }}
          >
            Save to a file
          </button>
          <button type="button" onClick={() => input.current!.click()}>
            Bring back from a file
          </button>
        </div>
      )}
      <input
        ref={input}
        type="file"
        hidden
        aria-label="File with your data"
        accept=".json,application/json"
        onChange={(e) => {
          void open(e.currentTarget.files?.[0]);
          // the same file can be chosen twice
          e.currentTarget.value = "";
        }}
      />
      <p aria-live="polite">{says}</p>
    </section>
  );
}
