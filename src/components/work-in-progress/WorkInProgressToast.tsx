"use client";

import { Hammer } from "lucide-react";
import { useEffect, useState } from "react";
import { CLOSED_PARAM } from "@/lib/workInProgress";
import "./toast.css";

const SHOW = "work-in-progress";
const VISIBLE_MS = 3600;
const LEAVE_MS = 240;

export function showWorkInProgress() {
  window.dispatchEvent(new Event(SHOW));
}

export default function WorkInProgressToast() {
  // Each showing gets a new id, so a repeat click replays the entrance.
  const [note, setNote] = useState<{ id: number; leaving: boolean } | null>(null);

  useEffect(() => {
    let id = 0;
    let timers: ReturnType<typeof setTimeout>[] = [];
    const clear = () => timers.forEach(clearTimeout);
    const show = () => {
      clear();
      setNote({ id: ++id, leaving: false });
      timers = [
        setTimeout(() => setNote({ id, leaving: true }), VISIBLE_MS),
        setTimeout(() => setNote(null), VISIBLE_MS + LEAVE_MS),
      ];
    };
    window.addEventListener(SHOW, show);

    // Someone opened a closed case study by its address and was sent here.
    if (new URLSearchParams(window.location.search).has(CLOSED_PARAM)) {
      timers = [
        setTimeout(() => {
          const url = new URL(window.location.href);
          url.searchParams.delete(CLOSED_PARAM);
          window.history.replaceState(window.history.state, "", url);
          show();
        }, 700),
      ];
    }
    return () => {
      clear();
      window.removeEventListener(SHOW, show);
    };
  }, []);

  return (
    <div className="wip-toast" role="status">
      {note ? (
        <div key={note.id} className="wip-toast__note" data-leaving={note.leaving || undefined}>
          <Hammer size={17} strokeWidth={2} aria-hidden />
          <span>This case study is currently a work in progress.</span>
        </div>
      ) : null}
    </div>
  );
}
