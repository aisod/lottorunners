import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { getSupabaseClient } from "@/lib/supabase/client";

export const Route = createFileRoute("/admin/chat-reports")({ component: ChatReports });

type Report = {
  message_id: number;
  reporter_id: string;
  job_id: string;
  reason: string;
  status: string;
};
type Message = { id: number; kind: string; body: string; created_at: string };

function ChatReports() {
  const [reports, setReports] = useState<Report[]>([]);
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState<Report | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [resolution, setResolution] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const refresh = useCallback(async () => {
    setLoading(true);
    const result = await getSupabaseClient()?.rpc("admin_chat_report_queue", { p_offset: offset });
    if (!result || result.error) setError("Could not load reports. Try again.");
    else {
      setReports(result.data as Report[]);
      setError("");
    }
    setLoading(false);
  }, [offset]);
  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function open(report: Report) {
    setSelected(report);
    setMessages([]);
    setResolution("");
    setError("");
    setBusy(true);
    const result = await getSupabaseClient()?.rpc("admin_chat_report_context", {
      p_message: report.message_id,
      p_reporter: report.reporter_id,
    });
    if (!result || result.error) setError("Could not load report context. Try again.");
    else setMessages(result.data as Message[]);
    setBusy(false);
  }

  async function resolve(status: "resolved" | "dismissed") {
    if (!selected || !resolution.trim() || busy) return;
    setBusy(true);
    const result = await getSupabaseClient()?.rpc("admin_resolve_chat_report", {
      p_message: selected.message_id,
      p_reporter: selected.reporter_id,
      p_status: status,
      p_resolution: resolution.trim(),
    });
    if (!result || result.error || !result.data)
      setError("Could not update this report. Refresh and try again.");
    else {
      setSelected(null);
      setMessages([]);
      await refresh();
    }
    setBusy(false);
  }

  return (
    <main className="space-y-4">
      <h1 className="text-2xl font-bold">Chat reports</h1>
      <p>Review reported messages and their nearby context.</p>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      <Button type="button" variant="outline" onClick={() => void refresh()} disabled={loading}>
        Refresh queue
      </Button>
      {loading ? (
        <p>Loading reports…</p>
      ) : reports.length === 0 && !error ? (
        <p>No reports in the queue.</p>
      ) : null}
      <div className="flex gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={loading || offset === 0}
          onClick={() => setOffset(Math.max(0, offset - 100))}
        >
          Previous
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={loading || reports.length < 100}
          onClick={() => setOffset(offset + 100)}
        >
          Next
        </Button>
      </div>
      {reports.map((report) => (
        <article
          key={`${report.message_id}:${report.reporter_id}`}
          className="space-y-2 rounded-xl border bg-card p-4"
        >
          <p className="break-all">Booking {report.job_id}</p>
          <p>
            Status: {report.status} · Reason: {report.reason}
          </p>
          <Button type="button" variant="outline" disabled={busy} onClick={() => void open(report)}>
            View report
          </Button>
        </article>
      ))}
      {selected && (
        <section className="space-y-3 rounded-xl border bg-card p-4" aria-label="Report details">
          <h2 className="font-semibold">Reported message and context</h2>
          {messages.map((message) => (
            <p key={message.id} className="break-words">
              {message.id === selected.message_id ? "Reported: " : "Context: "}
              {message.kind === "photo" ? "Photo attachment (preview unavailable)" : message.body}
            </p>
          ))}
          {selected.status === "open" && (
            <>
              <label className="block" htmlFor="report-resolution">
                Resolution
              </label>
              <textarea
                id="report-resolution"
                className="w-full rounded border p-2"
                maxLength={2000}
                value={resolution}
                onChange={(event) => setResolution(event.target.value)}
              />
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  disabled={busy || !resolution.trim()}
                  onClick={() => void resolve("resolved")}
                >
                  Resolve
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy || !resolution.trim()}
                  onClick={() => void resolve("dismissed")}
                >
                  Dismiss report
                </Button>
              </div>
            </>
          )}
        </section>
      )}
    </main>
  );
}
