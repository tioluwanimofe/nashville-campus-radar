import { CloudOff, Share, X } from "lucide-react";
import { useFreshness } from "../lib/offline";
import { dismissInstall, install, useInstallHint } from "../lib/install";

function when(ms: number) {
  return new Date(ms).toLocaleString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

/** Says plainly when the screen isn't live, so nobody walks over for old news. */
export function OfflineNotice() {
  const fresh = useFreshness();
  if (fresh.ok) return null;
  return (
    <p role="status" className="card mb-5 flex items-start gap-2.5 px-4 py-3 text-sm text-ink-soft">
      <CloudOff className="mt-0.5 size-4 shrink-0 text-ember" />
      <span>
        <strong className="text-ink">Can’t get new events right now.</strong>{" "}
        {fresh.savedAt
          ? `This is what was listed ${when(fresh.savedAt)}. Check again before you head over.`
          : "This page isn’t saved on your phone yet. Try again when you have a connection."}
      </span>
    </p>
  );
}

export function InstallHint() {
  const kind = useInstallHint();
  if (!kind) return null;
  return (
    <div className="card mb-5 flex items-center gap-3 px-4 py-2.5 text-sm text-ink-soft">
      <p className="min-w-0 flex-1">
        {kind === "iphone" ? (
          <>
            Keep Campus Radar on your phone: tap <Share className="inline size-4 align-[-3px]" aria-hidden />{" "}
            <strong className="text-ink">Share</strong>, then{" "}
            <strong className="text-ink">Add to Home Screen</strong>.
          </>
        ) : (
          "Keep Campus Radar on your home screen."
        )}
      </p>
      {kind === "button" ? (
        <button
          type="button"
          onClick={() => void install()}
          className="rounded-full bg-tomato px-3.5 py-1.5 font-semibold text-white"
        >
          Install
        </button>
      ) : null}
      <button
        type="button"
        onClick={dismissInstall}
        aria-label="Hide this tip"
        className="-mr-1.5 grid size-9 shrink-0 place-items-center rounded-full hover:bg-line/60 hover:text-ink"
      >
        <X className="size-4" />
      </button>
    </div>
  );
}
