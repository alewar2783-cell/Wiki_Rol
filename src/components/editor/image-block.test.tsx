import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { es } from "@/i18n/es";
import { ImageBlock } from "./image-block";

// Sin DOM ni servidor: la subida y el router se sustituyen por nada (solo se mira el HTML).
vi.mock("./use-image-upload", () => ({
  useImageUpload: () => ({ upload: async () => null, uploading: false, error: null }),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => {} }) }));

const HREF =
  "/w/eldoria/imagen/asset-1/editar?para=bloque:b1&pagina=p1&volver=%2Fw%2Feldoria%2Fp%2Fp1";

const image = (width: number | null, height: number | null) => ({
  url: "https://x/a.webp",
  thumbUrl: "https://x/t.webp",
  width,
  height,
});

function render(props: Partial<Parameters<typeof ImageBlock>[0]> = {}) {
  return renderToStaticMarkup(
    <ImageBlock
      worldId="w1"
      caption=""
      image={image(1200, 800)}
      missing={false}
      onUploaded={() => {}}
      onCaption={() => {}}
      canEditImage={false}
      editHref={null}
      {...props}
    />,
  );
}

describe("ImageBlock: botón «Editar imagen»", () => {
  it("el GM, con la imagen cargada, ve un enlace «Editar imagen» al editor", () => {
    const html = render({ canEditImage: true, editHref: HREF });
    expect(html).toContain(es.imageEditor.editImage);
    expect(html).toMatch(/<a [^>]*href="[^"]*imagen\/asset-1\/editar/);
    expect(html).not.toContain(es.imageEditor.errors.tooBig);
  });

  it("sin canEditImage (jugador) no hay enlace ni botón", () => {
    const html = render({ canEditImage: false, editHref: HREF });
    expect(html).not.toContain(es.imageEditor.editImage);
    expect(html).not.toContain("/editar");
  });

  it("sin editHref no hay enlace aunque canEditImage sea verdadero", () => {
    const html = render({ canEditImage: true, editHref: null });
    expect(html).not.toContain(es.imageEditor.editImage);
  });

  it("sin imagen cargada (sube o falta) no hay botón de edición", () => {
    const html = render({ canEditImage: true, editHref: HREF, image: undefined });
    expect(html).not.toContain(es.imageEditor.editImage);
  });

  it("una imagen de 5000×3000 deja el botón deshabilitado y avisa", () => {
    const html = render({ canEditImage: true, editHref: HREF, image: image(5000, 3000) });
    expect(html).toContain(es.imageEditor.editImage);
    expect(html).toContain(es.imageEditor.errors.tooBig);
    expect(html).toMatch(/<button [^>]*disabled/);
    expect(html).not.toContain("/editar");
  });

  it("una imagen sin medidas conocidas también queda deshabilitada", () => {
    const html = render({ canEditImage: true, editHref: HREF, image: image(null, null) });
    expect(html).toMatch(/<button [^>]*disabled/);
    expect(html).toContain(es.imageEditor.errors.tooBig);
  });
});

describe("ImageBlock: «Volver a la original»", () => {
  it("con onRevert (y permiso de edición) aparece el botón", () => {
    const html = render({ canEditImage: true, editHref: HREF, onRevert: async () => null });
    expect(html).toContain(es.imageEditor.revertImage);
  });

  it("sin onRevert no aparece", () => {
    const html = render({ canEditImage: true, editHref: HREF });
    expect(html).not.toContain(es.imageEditor.revertImage);
  });

  it("un jugador nunca lo ve, aunque llegue onRevert", () => {
    const html = render({ canEditImage: false, editHref: null, onRevert: async () => null });
    expect(html).not.toContain(es.imageEditor.revertImage);
  });
});
