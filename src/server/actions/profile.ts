"use server";

import { es } from "@/i18n/es";
import { createSupabaseServerClient } from "@/server/supabase";

export type UploadAvatarResult = { error: string | null };

const MAX_AVATAR_BYTES = 1024 * 1024; // 1 MB, igual que el límite del bucket "avatars"

/**
 * Guarda la foto de perfil (ya comprimida a WebP en el navegador) en avatars/{id}/avatar.webp.
 * La subida usa la sesión del usuario: las reglas de Storage impiden escribir en otra carpeta.
 */
export async function uploadAvatar(formData: FormData): Promise<UploadAvatarResult> {
  const file = formData.get("avatar");
  if (!(file instanceof File) || file.size === 0) {
    return { error: es.profile.errors.noFile };
  }
  if (file.type !== "image/webp") {
    return { error: es.profile.errors.wrongType };
  }
  if (file.size > MAX_AVATAR_BYTES) {
    return { error: es.profile.errors.tooBig };
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { error: es.profile.errors.notSignedIn };
  }

  const path = `${user.id}/avatar.webp`;
  const { error: uploadError } = await supabase.storage
    .from("avatars")
    .upload(path, file, { upsert: true, contentType: "image/webp" });
  if (uploadError) {
    return { error: es.profile.errors.uploadFailed };
  }

  const { error: updateError } = await supabase
    .from("profiles")
    .update({ avatar_path: path })
    .eq("id", user.id);
  if (updateError) {
    return { error: es.profile.errors.uploadFailed };
  }

  return { error: null };
}
