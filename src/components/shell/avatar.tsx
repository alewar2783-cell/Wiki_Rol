import Image from "next/image";

/** La foto de perfil, o la inicial si no hay. */
export function Avatar({
  profile,
  size,
}: {
  profile: { name: string; avatarUrl: string | null };
  size: number;
}) {
  return profile.avatarUrl ? (
    // unoptimized: la foto viene con una URL firmada temporal
    <Image
      src={profile.avatarUrl}
      alt=""
      width={size}
      height={size}
      unoptimized
      className="rounded-full object-cover"
      style={{ width: size, height: size }}
    />
  ) : (
    <span
      aria-hidden
      className="bg-wiki-selected text-wiki-text font-display grid place-items-center rounded-full font-bold uppercase"
      style={{ width: size, height: size, fontSize: size * 0.5 }}
    >
      {profile.name.slice(0, 1)}
    </span>
  );
}
