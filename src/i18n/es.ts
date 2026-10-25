// Textos de la interfaz en español, centralizados (CODESTYLE §1).
// Si algún día hace falta otro idioma, solo se traduce este archivo.

export const es = {
  app: {
    name: "Wiki Rol",
    tagline: "La wiki de tus mundos de rol: lore, secretos, fichas y dados en un solo lugar.",
  },
  auth: {
    signIn: "Entrar",
    signUp: "Crear cuenta",
    signingIn: "Entrando…",
    signingUp: "Creando cuenta…",
    nameLabel: "Tu nombre",
    emailLabel: "Email",
    passwordLabel: "Contraseña",
    passwordHint: "Mínimo 6 caracteres.",
    toSignUp: "¿No tienes cuenta? Crear una",
    toSignIn: "¿Ya tienes cuenta? Entrar",
    or: "o",
    localDevNote:
      "Modo local: cuentas de prueba gm@wiki.local, ana@wiki.local y bruno@wiki.local (contraseña wiki-local-1234).",
    errors: {
      missingFields: "Completa todos los campos.",
      invalidCredentials: "Email o contraseña incorrectos.",
      emailTaken: "Ya existe una cuenta con ese email.",
      weakPassword: "La contraseña es demasiado corta (mínimo 6 caracteres).",
      rateLimited: "Demasiados intentos seguidos. Espera un momento y prueba otra vez.",
      confirmEmail: "Revisa tu email para confirmar la cuenta.",
      generic: "Algo salió mal. Prueba otra vez en unos segundos.",
    },
    signInWithGoogle: "Entrar con Google",
    signOut: "Cerrar sesión",
    privacyNote: "Solo usamos tu nombre, tu foto y tu email de Google.",
    errorTitle: "No se pudo iniciar sesión",
    errorBody: "Algo falló al volver de Google. Prueba otra vez en unos segundos.",
    backHome: "Volver a la portada",
  },
  panel: {
    title: "Tu panel",
    loading: "Cargando tu perfil…",
    greeting: "Hola,",
    worldsTitle: "Tus mundos",
    worldsEmpty: "Todavía no tienes mundos. Crear mundos y unirse a partidas llega en la F1.",
  },
  home: {
    previewLink: "Ver la vista previa del diseño",
  },
  shell: {
    searchPlaceholder: "Buscar en el mundo…",
    searchShortcut: "Ctrl K",
    sidebarTitle: "Mundo de ejemplo",
    favorites: "Favoritos",
    navigation: "Navegación",
    openMenu: "Abrir menú",
    rollLog: "Registro de tiradas",
    account: "Cuenta",
  },
  nav: {
    wiki: "Wiki",
    sheet: "Ficha",
    dice: "Dados",
    log: "Registro",
    journal: "Diario",
    maps: "Mapas",
    timeline: "Cronología",
    graph: "Grafo",
    settings: "Ajustes",
  },
  demo: {
    badge: "Vista previa del diseño (F0) — los datos son de ejemplo",
  },
} as const;
