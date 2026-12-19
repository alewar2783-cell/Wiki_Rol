"use client";

import { CameraIcon } from "@/components/icons/camera";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { es } from "@/i18n/es";
import { compressToWebp } from "@/lib/images/compress-to-webp";
import { uploadAvatar } from "@/server/actions/profile";

const AVATAR_MAX_SIDE = 512; // píxeles: suficiente para una foto de perfil

// Botón "Cambiar foto": comprime la imagen en el navegador y la sube.
export function AvatarUploader() {
  const inputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function handleFile(file: File | undefined) {
    if (!file) return;
    setError(null);
    startTransition(async () => {
      try {
        const webp = await compressToWebp(file, AVATAR_MAX_SIDE);
        const formData = new FormData();
        formData.append("avatar", new File([webp], "avatar.webp", { type: "image/webp" }));
        const result = await uploadAvatar(formData);
        if (result.error) {
          setError(result.error);
          return;
        }
        // Vuelve a pedir la página al servidor para mostrar la foto nueva
        router.refresh();
      } catch {
        setError(es.profile.errors.unreadable);
      } finally {
        if (inputRef.current) inputRef.current.value = "";
      }
    });
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="sr-only"
        aria-label={es.profile.changePhoto}
        onChange={(event) => handleFile(event.target.files?.[0])}
      />
      <button
        type="button"
        disabled={pending}
        onClick={() => inputRef.current?.click()}
        className="border-wiki-border text-wiki-muted hover:text-wiki-text rounded-wiki flex items-center gap-1 border px-2 py-1 text-xs disabled:opacity-60"
      >
        <CameraIcon size={14} />
        {pending ? es.profile.uploading : es.profile.changePhoto}
      </button>
      <p aria-live="polite" className="text-wiki-danger text-xs">
        {error}
      </p>
    </div>
  );
}
