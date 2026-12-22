import { langPref } from "./prefs";

/** Spanish for every UI string. The English text is the key, so a missing entry just shows English. */
const ES: Record<string, string> = {
  // navigation and profile menu
  Main: "Principal",
  Search: "Buscar",
  Bookmarks: "Marcadores",
  Diary: "Diario",
  Profile: "Perfil",
  Settings: "Ajustes",
  "Log out": "Cerrar sesión",
  "Back to top": "Volver arriba",
  // sign in and up
  "Create account": "Crear cuenta",
  "Log in": "Iniciar sesión",
  Username: "Usuario",
  Password: "Contraseña",
  "At least 12 characters.": "Al menos 12 caracteres.",
  "Sign up": "Registrarse",
  "Have an account?": "¿Ya tienes cuenta?",
  "New here?": "¿Eres nuevo?",
  "Create an account": "Crea una cuenta",
  // search
  "Search albums": "Buscar álbumes",
  "Search by": "Buscar por",
  Album: "Álbum",
  "Artist or group": "Artista o grupo",
  Song: "Canción",
  "Sort by": "Ordenar por",
  "Most popular": "Más populares",
  "Oldest first": "Más antiguos primero",
  "Newest first": "Más recientes primero",
  "Search for": "Buscar",
  "Filter by artist": "Filtrar por artista",
  Artist: "Artista",
  Searching: "Buscando",
  "No albums found for “{q}”.": "No se encontraron álbumes para “{q}”.",
  "Studio albums": "Álbumes de estudio",
  Compilations: "Recopilatorios",
  "Live, soundtracks & other": "En vivo, bandas sonoras y otros",
  Bookmark: "Marcar",
  Bookmarked: "Marcado",
  "Bookmark {name} by {artist}": "Marcar {name} de {artist}",
  // album page
  Tracks: "Canciones",
  "No track list available for this album.": "No hay lista de canciones para este álbum.",
  // bookmarks
  "My bookmarks": "Mis marcadores",
  "No bookmarks yet. ": "Aún no hay marcadores. ",
  "Search for an album": "Busca un álbum",
  " to add one.": " para añadir uno.",
  Albums: "Álbumes",
  Songs: "Canciones",
  Remove: "Quitar",
  "Remove {name}": "Quitar {name}",
  "{n} of 5 stars": "{n} de 5 estrellas",
  // diary
  "Nothing logged yet. Open a ": "Aún no hay registros. Abre un ",
  bookmark: "marcador",
  " and press Log.": " y pulsa Registrar.",
  Month: "Mes",
  Day: "Día",
  "Album / Song": "Álbum / Canción",
  Released: "Año",
  Rating: "Valoración",
  Like: "Me gusta",
  Review: "Reseña",
  Edit: "Editar",
  Liked: "Me gusta",
  "Not liked": "No me gusta",
  "Review: {review}": "Reseña: {review}",
  "Edit {name} entry": "Editar entrada de {name}",
  "Remove {name} from the diary": "Quitar {name} del diario",
  // popup
  Awful: "Pésimo",
  Poor: "Malo",
  Good: "Bueno",
  Great: "Muy bueno",
  Masterpiece: "Obra maestra",
  "Rate this": "Valora esto",
  "Rate {name} {n} of 5": "Valorar {name} con {n} de 5",
  "Listened on": "Escuchado el",
  "Date listened": "Fecha de escucha",
  "Add a review…": "Añade una reseña…",
  Tags: "Etiquetas",
  "Enter to add": "Enter para añadir",
  "eg. vinyl": "ej. vinilo",
  "Remove tag {tag}": "Quitar etiqueta {tag}",
  "Logged ✓": "Registrado ✓",
  "View diary": "Ver diario",
  Save: "Guardar",
  Log: "Registrar",
  Close: "Cerrar",
  // settings
  Theme: "Tema",
  Light: "Claro",
  Dark: "Oscuro",
  Language: "Idioma",
  Backup: "Copia de seguridad",
  Restore: "Restaurar",
  "Download backup": "Descargar copia",
  "Restore from file": "Restaurar desde archivo",
  "Restoring replaces all your bookmarks and diary. Continue?": "Restaurar reemplaza todos tus marcadores y tu diario. ¿Continuar?",
  "This isn't a valid backup file.": "Este no es un archivo de copia válido.",
  Account: "Cuenta",
  "Change username": "Cambiar usuario",
  "Change password": "Cambiar contraseña",
  "Current password": "Contraseña actual",
  "New password": "Nueva contraseña",
  "Saved ✓": "Guardado ✓",
  "Password changed ✓": "Contraseña cambiada ✓",
  "Other devices were signed out.": "Se cerró la sesión en los demás dispositivos.",
  // page chrome
  "Loading…": "Cargando…",
  Oops: "¡Vaya!",
  "Something went wrong.": "Algo salió mal.",
  "Back to start": "Volver al inicio",
  // messages that come from the server
  "Wrong username or password.": "Usuario o contraseña incorrectos.",
  "That username is already taken.": "Ese usuario ya está en uso.",
  "Too many failed attempts. Try again later.": "Demasiados intentos fallidos. Inténtalo más tarde.",
  "The current password is wrong.": "La contraseña actual es incorrecta.",
  "MusicBrainz isn't responding. Try again soon.": "MusicBrainz no responde. Inténtalo de nuevo en un rato.",
  "Album not found.": "Álbum no encontrado.",
  "Bookmark not found.": "Marcador no encontrado.",
  "Diary entry not found.": "Entrada del diario no encontrada.",
  "Can't reach the server. Check your connection and try again.":
    "No se puede conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.",
};

/** Translate `text` into the chosen language; `{name}` placeholders are filled from `vars`. */
export function t(text: string, vars: Record<string, string | number> = {}): string {
  const base = langPref.get() === "es" ? (ES[text] ?? text) : text;
  return base.replace(/\{(\w+)\}/g, (whole, name) => String(vars[name] ?? whole));
}

/** `t`, plus a re-render of the calling component when the language changes. */
export function useT() {
  langPref.use();
  return t;
}
