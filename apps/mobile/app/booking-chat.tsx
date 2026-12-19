import { locationPermission } from "../src/location";
import { usePrompt } from "../src/ui/feedback/Prompt";
import { useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Image } from "react-native";
import * as Location from "expo-location";
import { pickJpeg } from "../src/private-images";
import { useStore } from "../src/store";
import { db } from "../src/supabase";
import { Body, Button, Card } from "../src/ui";
import { ErrorText, Field, Page, useAction } from "../src/ui/Forms";

type Message = {
  id: number;
  kind: "text" | "photo" | "location" | "status";
  body: string;
  mine: boolean;
};

type Send = {
  request: string;
  kind: "text" | "photo" | "location";
  body: string;
  bytes?: ArrayBuffer;
};

const statusLabels: Record<string, string> = {
  accepted: "Runner assigned",
  en_route: "Runner is on the way",
  arrived: "Runner arrived",
  in_progress: "Booking started",
  completed: "Booking completed",
  cancelled: "Booking cancelled",
};

async function rpc<T>(name: string, args?: Record<string, unknown>): Promise<T> {
  if (!db) throw Error("Sign in to open booking chat.");
  const result = await db.rpc(name, args);
  if (result.error) throw Error("Booking chat request failed.");
  return result.data as T;
}

export default function BookingChat() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { account } = useStore();
  const userId = account.session?.user.id;
  return id && userId ? (
    <Thread key={userId + "/" + id} jobId={id} userId={userId} />
  ) : (
    <Page title="Booking chat">
      <Body>Sign in to open this booking chat.</Body>
    </Page>
  );
}

function Thread({ jobId, userId }: { jobId: string; userId: string }) {
  const { prompt, promptView } = usePrompt();
  const [thread, setThread] = useState("");
  const currentThread = useRef("");
  const [latest, setLatest] = useState<Message[]>([]);
  const [archive, setArchive] = useState<Message[]>([]);
  const [more, setMore] = useState(true);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState<Send | null>(null);
  const [loadError, setLoadError] = useState("");
  const [permissionError, setPermissionError] = useState("");

  useEffect(() => {
    let active = true;
    let loading = false;
    async function refresh() {
      if (loading) return;
      loading = true;
      try {
        const id = await rpc<string>("open_booking_chat", { p_job_id: jobId });
        const [items, writable] = await Promise.all([
          rpc<Message[]>("booking_chat_history", { p_thread: id }),
          rpc<boolean>("booking_chat_can_send", { p_thread: id }),
        ]);
        if (!active) return;
        setThread(id);
        if (currentThread.current !== id) {
          currentThread.current = id;
          setArchive([]);
          setMore(items.length === 30);
          setPending(null);
          setDraft("");
        }
        setLatest(items);
        setOpen(writable);
        setLoadError("");
      } catch {
        if (active) {
          setThread("");
          setLatest([]);
          setArchive([]);
          setOpen(false);
          setLoadError("Could not open this booking chat. We will try again.");
        }
      } finally {
        loading = false;
      }
    }
    void refresh();
    const timer = setInterval(refresh, 4000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [jobId]);

  async function send(message: Send) {
    if (message.bytes && db) {
      const bucket = db.storage.from("booking-chat-photos");
      const upload = await bucket.upload(message.body, message.bytes, {
        contentType: "image/jpeg",
        cacheControl: "0",
      });
      if (upload.error && !(await bucket.exists(message.body)).data)
        throw Error("Photo upload failed.");
    }
    await rpc("send_booking_chat", {
      p_thread: thread,
      p_request: message.request,
      p_kind: message.kind,
      p_body: message.body,
    });
    if (thread !== currentThread.current) return;
    setPending(null);
    if (message.kind === "text") setDraft("");
  }

  const action = useAction(async (kind: Send["kind"] | "retry") => {
    setPermissionError("");
    if (kind === "retry") {
      if (pending) await send(pending);
      return;
    }
    let body = draft.trim();
    let bytes: ArrayBuffer | undefined;
    const request = await rpc<string>("booking_chat_request_id");
    if (kind === "photo") {
      bytes = await pickJpeg(false);
      if (!bytes) return;
      body = thread + "/" + userId + "/" + request + ".jpg";
    }
    if (kind === "location") {
      if (!await locationPermission()) {
        setPermissionError("Allow location access to share your current location.");
        return;
      }
      const { coords } = await Location.getCurrentPositionAsync();
      body = coords.latitude.toFixed(6) + "," + coords.longitude.toFixed(6);
    }
    if (thread !== currentThread.current) return;
    const message = { request, kind, body, bytes };
    setPending(message);
    await send(message);
  }, "Could not send the message. Try again.");
  const older = useAction(async (before: number) => {
    const items = await rpc<Message[]>("booking_chat_history", {
      p_thread: thread,
      p_before: before,
    });
    if (thread === currentThread.current) {
      setArchive((rows) => [...rows, ...items].slice(-120));
      setMore(items.length === 30);
    }
  }, "Could not load earlier messages.");
  const moderate = useAction(async (message?: number, reason?: "unsafe" | "spam" | "other") => {
    if (message === undefined) {
      await rpc("booking_chat_block", { p_thread: thread });
      if (thread === currentThread.current) setOpen(false);
    } else {
      if (!reason) throw Error("Select a report reason.");
      await rpc("booking_chat_report_reason", { p_thread: thread, p_message: message, p_reason: reason });
      prompt("Message reported", "Your report was saved with this booking.");
    }
  }, "Could not save your request.");
  const items = [...new Map([...latest, ...archive].map((row) => [row.id, row])).values()].sort(
    (a, b) => b.id - a.id,
  );
  const last = items.at(-1);
  return (
    <Page title="Booking chat">
      {promptView}
      <ErrorText
        message={loadError || permissionError || action.error || older.error || moderate.error}
      />
      {open && (
        <Card>
          <Field
            label="Message"
            value={draft}
            onChangeText={setDraft}
            maxLength={2000}
            editable={!pending && !action.busy}
          />
          {pending ? (
            <Button
              label="Retry message"
              onPress={() => action.run("retry")}
              disabled={action.busy}
            />
          ) : (
            <>
              <Button
                label="Send message"
                onPress={() => action.run("text")}
                disabled={action.busy || !draft.trim()}
              />
              <Button
                label="Share photo"
                variant="secondary"
                onPress={() => action.run("photo")}
                disabled={action.busy}
              />
              <Button
                label="Share current location"
                variant="secondary"
                disabled={action.busy}
                onPress={() =>
                  prompt(
                    "Share current location?",
                    "The other person in this booking will see your location.",
                    [
                      { text: "Cancel", style: "cancel" },
                      { text: "Share", onPress: () => action.run("location") },
                    ],
                  )
                }
              />
            </>
          )}
          <Button
            label="Block contact"
            variant="subtle"
            disabled={moderate.busy}
            onPress={() =>
              prompt(
                "Block contact?",
                "Neither of you will be able to send messages to each other.",
                [
                  { text: "Cancel", style: "cancel" },
                  { text: "Block", style: "destructive", onPress: () => moderate.run() },
                ],
              )
            }
          />
        </Card>
      )}
      {!open && !!thread && (
        <Body muted>
          You can't send messages in this chat. It is closed, or one of you has blocked the other.
          Earlier messages stay visible.
        </Body>
      )}
      {!!thread && <Body muted>Messages refresh about every 4 seconds.</Body>}
      {items.map((message) => (
        <Card key={message.id}>
          <Body muted>
            {message.kind === "status"
              ? "Booking update"
              : message.mine
                ? "You"
                : "Booking contact"}
          </Body>
          {message.kind === "photo" ? (
            <Photo path={message.body} />
          ) : (
            <Body>
              {message.kind === "status"
                ? statusLabels[message.body]
                : message.kind === "location"
                  ? "Shared location: " + message.body
                  : message.body}
            </Body>
          )}
          {!message.mine && message.kind !== "status" && (
            <Button
              label="Report message"
              variant="subtle"
              disabled={moderate.busy}
              onPress={() => prompt("Report message", "Why are you reporting this message?", [
                { text: "Unsafe or harassment", onPress: () => void moderate.run(message.id, "unsafe") },
                { text: "Spam or other", onPress: () => prompt("Choose a reason", undefined, [
                  { text: "Spam", onPress: () => void moderate.run(message.id, "spam") },
                  { text: "Other", onPress: () => void moderate.run(message.id, "other") },
                  { text: "Cancel", style: "cancel" },
                ]) },
                { text: "Cancel", style: "cancel" },
              ])}
            />
          )}
        </Card>
      ))}
      {last && more && items.length < 150 && (
        <Button
          label="Load earlier messages"
          variant="secondary"
          disabled={older.busy}
          onPress={() => older.run(last.id)}
        />
      )}
    </Page>
  );
}

function Photo({ path }: { path: string }) {
  const [url, setUrl] = useState("");
  const load = useAction(async () => {
    const result = await db?.storage.from("booking-chat-photos").createSignedUrl(path, 30);
    if (!result?.data) throw Error("Photo unavailable.");
    setUrl(result.data.signedUrl);
  }, "Could not open photo.");
  return (
    <>
      {url ? (
        <Image
          source={{ uri: url }}
          accessibilityLabel="Shared booking photo"
          style={{ height: 200, width: "100%", resizeMode: "contain" }}
          onError={() => setUrl("")}
        />
      ) : (
        <Button
          label="Open shared photo"
          variant="secondary"
          disabled={load.busy}
          onPress={() => load.run()}
        />
      )}
      <ErrorText message={load.error} />
    </>
  );
}
