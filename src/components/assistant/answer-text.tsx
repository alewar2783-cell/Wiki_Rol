import Link from "next/link";
import { type Inline, parseAnswer } from "@/lib/assistant/text";

/** La respuesta de la IA, con formato simple. Solo enlaza a páginas de este mundo. */
export function AnswerText({ text, worldSlug }: { text: string; worldSlug: string }) {
  const inline = (parts: Inline[]) =>
    parts.map((part, index) => {
      if (part.kind === "bold") return <strong key={index}>{part.text}</strong>;
      if (part.kind === "italic") return <em key={index}>{part.text}</em>;
      if (part.kind === "code") return <code key={index}>{part.text}</code>;
      if (part.kind === "page") {
        return (
          <Link
            key={index}
            href={`/w/${worldSlug}/p/${part.id}`}
            className="text-wiki-link hover:underline"
          >
            {part.text}
          </Link>
        );
      }
      return part.text;
    });
  return parseAnswer(text).map((block, index) => {
    if (block.kind === "heading") {
      return (
        <p key={index} className="font-bold">
          {inline(block.inline)}
        </p>
      );
    }
    if (block.kind === "paragraph") {
      return (
        <p key={index} className="whitespace-pre-line">
          {inline(block.inline)}
        </p>
      );
    }
    const List = block.ordered ? "ol" : "ul";
    return (
      <List
        key={index}
        className={`flex flex-col gap-1 pl-5 ${block.ordered ? "list-decimal" : "list-disc"}`}
      >
        {block.items.map((item, at) => (
          <li key={at}>{inline(item)}</li>
        ))}
      </List>
    );
  });
}
