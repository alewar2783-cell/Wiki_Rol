import { create } from "zustand";
import { ProviderError, type ProviderProblem } from "@/lib/assistant/providers";
import { clearAssistant, savedConnections } from "@/lib/assistant/clear";
import { answerQuestion } from "@/lib/assistant/run";
import {
  type ChatMessage,
  readChat,
  readLink,
  readSetup,
  type Setup,
  type WikiLink,
  writeChat,
  writeLink,
  writeSetup,
} from "@/lib/assistant/storage";
import { disconnectAssistant } from "@/server/actions/assistant";
import { LinkLost, WikiDown, WikiLimit, wikiClient } from "@/lib/assistant/wiki";

// La charla con «Mi IA». Vive acá y no en el panel: cambiar a «Dados» mientras piensa no corta la respuesta.

export type AssistantProblem =
  ProviderProblem | "link_lost" | "wiki_down" | "wiki_limit" | "still_linked";
type Place = { title: string; id: string | null } | null;

type State = {
  /** De quién y de qué mundo es lo que está cargado. */
  user: string;
  world: string;
  setup: Setup | null;
  link: WikiLink | null;
  messages: ChatMessage[];
  busy: boolean;
  /** La herramienta que está usando. */
  tool: string | null;
  problem: AssistantProblem | null;
  load: (user: string, world: string) => void;
  saveSetup: (setup: Setup | null) => void;
  /** Con de quién y de qué mundo es: pudo cambiar de mundo mientras se conectaba. */
  saveLink: (user: string, world: string, link: WikiLink) => void;
  send: (text: string, place: Place) => Promise<void>;
  retry: (place: Place) => Promise<void>;
  stop: () => void;
  newChat: () => void;
  /** Corta el permiso y borra todo de este navegador. */
  forget: () => Promise<void>;
};

let running: AbortController | null = null;

const empty = { messages: [], busy: false, tool: null, problem: null };

function problemOf(error: unknown): AssistantProblem {
  if (error instanceof ProviderError) return error.reason;
  if (error instanceof LinkLost) return "link_lost";
  if (error instanceof WikiLimit) return "wiki_limit";
  return error instanceof WikiDown || error instanceof TypeError ? "wiki_down" : "failed";
}

export const useAssistantStore = create<State>((set, get) => {
  const stop = () => {
    running?.abort();
    running = null;
  };

  /** Contesta la última pregunta de la charla. */
  const run = async (place: Place) => {
    const { user, world, setup, link, messages } = get();
    if (!setup || !link || get().busy) return;
    const controller = new AbortController();
    running = controller;
    const mine = () => running === controller;
    set({ busy: true, tool: null, problem: null });
    try {
      const wiki = wikiClient(
        {
          // Siempre lo guardado: otra pestaña pudo renovar la llave
          read: () => readLink(user, world) ?? (mine() ? get().link : null),
          write: (fresh) => {
            writeLink(user, world, fresh);
            if (mine()) set({ link: fresh });
          },
        },
        controller.signal,
      );
      const start = await wiki.start();
      const answer = await answerQuestion({
        setup,
        wiki,
        start,
        messages,
        place,
        onTool: (tool) => mine() && set({ tool }),
        signal: controller.signal,
      });
      if (!mine()) return;
      const next: ChatMessage[] = [
        ...messages,
        { role: "assistant", text: answer.text, ...(answer.proposed && { proposed: true }) },
      ];
      writeChat(user, world, next);
      set({ messages: next });
    } catch (error) {
      if (!mine()) return;
      const problem = problemOf(error);
      if (problem === "link_lost") {
        writeLink(user, world, null);
        set({ link: null });
        // Que no quede ocupando uno de los 10 lugares
        void disconnectAssistant([link.connectionId]).catch(() => {});
      }
      set({ problem });
    } finally {
      if (mine()) {
        running = null;
        set({ busy: false, tool: null });
      }
    }
  };

  return {
    user: "",
    world: "",
    setup: null,
    link: null,
    ...empty,
    load(user, world) {
      if (get().user === user && get().world === world) return;
      stop();
      set({
        ...empty,
        user,
        world,
        setup: readSetup(user),
        link: readLink(user, world),
        messages: readChat(user, world),
      });
    },
    saveSetup(setup) {
      writeSetup(get().user, setup);
      set({ setup, problem: null });
    },
    saveLink(user, world, link) {
      writeLink(user, world, link);
      if (get().user === user && get().world === world) set({ link, problem: null });
    },
    async send(text, place) {
      const { user, world, messages, busy } = get();
      if (busy || !text.trim()) return;
      const next: ChatMessage[] = [...messages, { role: "user", text: text.trim() }];
      writeChat(user, world, next);
      set({ messages: next });
      await run(place);
    },
    retry: run,
    stop() {
      stop();
      set({ busy: false, tool: null });
    },
    newChat() {
      stop();
      writeChat(get().user, get().world, []);
      set(empty);
    },
    async forget() {
      stop();
      set({ busy: true, tool: null });
      const cut = await disconnectAssistant(savedConnections()).then(
        () => true,
        () => false,
      );
      clearAssistant();
      set({ ...empty, setup: null, link: null, problem: cut ? null : "still_linked" });
    },
  };
});
