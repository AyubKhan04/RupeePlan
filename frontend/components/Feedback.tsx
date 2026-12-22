"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { postJSON } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import Icon from "@/components/Icon";

/** "Was this page helpful?" with an optional anonymous comment. */
export default function Feedback() {
  const { t, lang } = useI18n();
  const path = usePathname() || "/";
  const [vote, setVote] = useState<1 | -1 | null>(null);
  const [comment, setComment] = useState("");
  const [state, setState] = useState<"idle" | "sent" | "error">("idle");

  useEffect(() => {
    setVote(null);
    setComment("");
    setState("idle");
  }, [path]);

  const page = path.toLowerCase().replace(/[^a-z0-9/\-]/g, "").slice(0, 60) || "/";
  const send = async (v: 1 | -1, text = "") => {
    try {
      await postJSON("/api/feedback", { page, vote: v, comment: text.slice(0, 500), lang });
      return true;
    } catch {
      return false;
    }
  };

  return (
    <aside className="feedback no-print" aria-labelledby="fb-q">
      {vote === null ? (
        <div className="fb-row">
          <span id="fb-q">{t("feedback.question")}</span>
          <button className="btn quiet" onClick={() => { setVote(1); send(1); }}><Icon name="yes" /> {t("feedback.yes")}</button>
          <button className="btn quiet" onClick={() => { setVote(-1); send(-1); }}><Icon name="no" /> {t("feedback.no")}</button>
        </div>
      ) : state === "sent" ? (
        <p role="status" id="fb-q">{t("feedback.sent")}</p>
      ) : (
        <form
          className="fb-form"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!comment.trim()) return;
            setState((await send(vote, comment)) ? "sent" : "error");
          }}
        >
          <p role="status" id="fb-q">{t("feedback.thanks")}</p>
          <label className="field-label" htmlFor="fb-c">{t("feedback.commentLabel")}</label>
          <div className="custom-row">
            <textarea id="fb-c" className="text-input" rows={2} maxLength={500} value={comment} onChange={(e) => setComment(e.target.value)} />
            <button className="btn secondary" type="submit" disabled={!comment.trim()}>{t("feedback.send")}</button>
          </div>
          {state === "error" && <p className="field-error" role="alert">{t("feedback.error")}</p>}
        </form>
      )}
    </aside>
  );
}
