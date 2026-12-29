import { useRef, useState } from "react";
import type { FormEvent } from "react";

import { chatResume, chatSend } from "@/api/generated";
import type { CallbackResponse, ChatResponse } from "@/api/generated";

import { ParticleSphere } from "./particle-sphere";

type Message = {
  id: string;
  role: "user" | "assistant";
  text: string;
};

const errorText = (error: unknown) => {
  if (typeof error === "object" && error !== null && "detail" in error) {
    const detail = (error as { detail?: unknown }).detail;
    if (typeof detail === "string") return detail;
  }
  return "Une erreur est survenue. Réessaie.";
};

export const JarvisChat = ({ appName }: { appName: string }) => {
  const [messages, setMessages] = useState<Message[]>([]);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [callbacks, setCallbacks] = useState<CallbackResponse[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const idRef = useRef(0);

  const nextId = () => `message-${++idRef.current}`;

  const applyResponse = (response: ChatResponse) => {
    setSessionId(response.session_id);
    setCallbacks(response.callbacks);
    if (response.status === "completed" && response.text) {
      setMessages((current) => [
        ...current,
        { id: nextId(), role: "assistant", text: response.text as string },
      ]);
    }
    if (response.status === "failed") {
      setError(response.error ?? "Jarvis a rencontré une erreur.");
    }
    if (response.status === "interrupted") {
      setError("L’action a été interrompue.");
    }
  };

  const send = async (event: FormEvent) => {
    event.preventDefault();
    const text = input.trim();
    if (!text || busy || callbacks.length > 0) return;

    setMessages((current) => [
      ...current,
      { id: nextId(), role: "user", text },
    ]);
    setInput("");
    setBusy(true);
    setError(null);

    const { data, error: requestError } = await chatSend({
      body: { message: text, session_id: sessionId },
    });
    if (requestError || !data) {
      setError(errorText(requestError));
      setBusy(false);
      return;
    }
    applyResponse(data);
    setBusy(false);
  };

  const resume = async (
    callback: CallbackResponse,
    decision: "allow" | "deny",
  ) => {
    if (!sessionId || busy) return;
    setBusy(true);
    setError(null);

    const { data, error: requestError } = await chatResume({
      body: {
        session_id: sessionId,
        turn_id: callback.turn_id,
        callback_id: callback.id,
        decision,
      },
    });
    if (requestError || !data) {
      setError(errorText(requestError));
      setBusy(false);
      return;
    }
    applyResponse(data);
    setBusy(false);
  };

  const disabled = busy || callbacks.length > 0;

  return (
    <main className="min-h-screen bg-[#050914] text-slate-100">
      <div className="mx-auto flex min-h-screen w-full max-w-3xl flex-col px-4 py-8">
        <header className="flex flex-col items-center text-center">
          <ParticleSphere />
          <h1 className="mt-2 text-3xl font-semibold">Bonjour, je suis {appName}.</h1>
          <p className="mt-2 text-sm text-slate-400">
            Réponds, rédige, analyse et automatise des tâches GitHub.
          </p>
        </header>

        <section className="mt-6 flex-1 space-y-4" aria-live="polite">
          {messages.length === 0 ? (
            <p className="text-center text-sm text-slate-500">
              Écris ton premier message ci-dessous.
            </p>
          ) : (
            messages.map((message) => (
              <div
                key={message.id}
                className={message.role === "user" ? "flex justify-end" : "flex justify-start"}
              >
                <p
                  className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-3 text-sm ${
                    message.role === "user"
                      ? "bg-slate-800 text-slate-100"
                      : "bg-slate-900/60 text-slate-200"
                  }`}
                >
                  {message.text}
                </p>
              </div>
            ))
          )}
          {busy && callbacks.length === 0 ? (
            <p className="text-sm text-slate-400">Jarvis réfléchit…</p>
          ) : null}
        </section>

        {error ? (
          <p role="alert" className="mb-3 text-sm text-red-300">
            {error}
          </p>
        ) : null}

        {callbacks.length > 0 ? (
          <div className="space-y-3 py-4">
            {callbacks.map((callback) => (
              <div
                key={callback.id}
                className="rounded-2xl border border-amber-400/30 bg-amber-400/10 p-4"
              >
                <p className="text-sm font-medium text-amber-100">
                  {callback.kind === "sign_in" ? "Connexion GitHub requise" : "Validation requise"}
                </p>
                {callback.title ? (
                  <p className="mt-1 text-xs text-amber-200/70">{callback.title}</p>
                ) : null}
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => resume(callback, "allow")}
                    className="rounded-full bg-slate-100 px-4 py-2 text-sm font-medium text-slate-950 disabled:opacity-40"
                  >
                    {callback.kind === "sign_in" ? "Je me suis connecté" : "Autoriser"}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => resume(callback, "deny")}
                    className="rounded-full border border-slate-600 px-4 py-2 text-sm text-slate-200 disabled:opacity-40"
                  >
                    Refuser
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : null}

        <form
          onSubmit={send}
          className="mt-4 flex items-center gap-2 rounded-full border border-slate-700 bg-slate-900/80 p-2 pl-5"
        >
          <input
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder="Ou écris ici..."
            disabled={disabled}
            className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-slate-500 disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={disabled || !input.trim()}
            className="rounded-full bg-slate-100 px-5 py-2 text-sm font-medium text-slate-950 disabled:opacity-40"
          >
            Envoyer
          </button>
        </form>
      </div>
    </main>
  );
};
