/**
 * Conciertos de la web, como datos estáticos con fecha completa (ISO, con año).
 *
 * Antes salían de las tablas `concerts` / `festis` de Supabase, con fechas sin
 * año ("6 nov") que había que adivinar. Eso hacía que un bolo ya tocado pudiera
 * reaparecer como próximo, y el cron acabaría borrando la gira entera al cabo
 * de un año. La Gira de Nadie ya no cambia, así que vive aquí fija; los
 * conciertos nuevos se añaden a PROXIMOS_CONCIERTOS.
 */

export interface Concierto {
  /** Fecha del bolo en formato ISO "YYYY-MM-DD". */
  fecha: string
  ciudad: string
  sala: string
  /** Nombre del evento cuando no es un bolo normal ("Besmaya & Friends"). */
  evento?: string
  link?: string
  /** Cartel en /public. El próximo concierto con cartel se anuncia al entrar en la web. */
  cartel?: string
}

const BESMAYA_FRIENDS_LINK =
  "https://www.universe.com/events/destinados-ayudar-presenta-besmaya-amigos-tickets-YPKG7C"

/** Conciertos posteriores a la Gira de Nadie. Para añadir uno, ponlo aquí. */
export const PROXIMOS_CONCIERTOS: Concierto[] = [
  {
    fecha: "2027-02-28",
    ciudad: "Madrid",
    sala: "La Riviera",
    evento: "Besmaya & Friends",
    link: BESMAYA_FRIENDS_LINK,
    cartel: "/cartel-besmaya-friends.jpg",
  },
]

/**
 * La Gira de Nadie completa: salas y festis juntos, del 30 ene al 28 nov de
 * 2026. Sacada del calendario "Besmaya - Agenda": solo bolos abiertos al
 * público (fuera eventos de marca, privados y los que no se anunciaron).
 * Todo ya tocado: la página la pinta siempre sin venta.
 */
export const GIRA_DE_NADIE: Concierto[] = [
  { fecha: "2026-01-30", ciudad: "Valencia", sala: "Palau Alameda" },
  { fecha: "2026-01-31", ciudad: "Zaragoza", sala: "Sala Oasis" },
  { fecha: "2026-02-06", ciudad: "A Coruña", sala: "Inn Club" },
  { fecha: "2026-02-07", ciudad: "Oviedo", sala: "Sala Tribeca" },
  { fecha: "2026-02-13", ciudad: "Madrid", sala: "Live Las Ventas" },
  { fecha: "2026-02-19", ciudad: "Murcia", sala: "Sala REM" },
  { fecha: "2026-03-05", ciudad: "Granada", sala: "Sala El Tren" },
  { fecha: "2026-03-06", ciudad: "Córdoba", sala: "Sala Impala" },
  { fecha: "2026-03-14", ciudad: "Baqueira", sala: "Polar Sound" },
  { fecha: "2026-03-19", ciudad: "Pamplona", sala: "Sala Zentral" },
  { fecha: "2026-03-20", ciudad: "Huesca", sala: "El Veintiuno" },
  { fecha: "2026-03-21", ciudad: "Valladolid", sala: "Sala Lava" },
  { fecha: "2026-04-24", ciudad: "Valencia", sala: "Palau Alameda" },
  { fecha: "2026-05-02", ciudad: "Punta Umbría", sala: "El Oasis" },
  { fecha: "2026-05-15", ciudad: "Sevilla", sala: "Interestelar" },
  { fecha: "2026-06-06", ciudad: "Madrid", sala: "Plaza de Lima", evento: "Visita del Papa" },
  { fecha: "2026-06-22", ciudad: "Segovia", sala: "Certamen Juancho Galera" },
  { fecha: "2026-06-27", ciudad: "Villafranca del Bierzo", sala: "Musicamino" },
  { fecha: "2026-07-03", ciudad: "Alcobendas", sala: "Opensky" },
  { fecha: "2026-07-04", ciudad: "Alcañiz", sala: "Gumma" },
  { fecha: "2026-07-16", ciudad: "Benicàssim", sala: "FIB" },
  { fecha: "2026-07-17", ciudad: "Castro Urdiales", sala: "Sonórica" },
  { fecha: "2026-07-18", ciudad: "Pontevedra", sala: "Big Sound" },
  { fecha: "2026-07-24", ciudad: "La Manga", sala: "Blacktrips" },
  { fecha: "2026-07-31", ciudad: "Borja", sala: "Amante Festival" },
  { fecha: "2026-08-01", ciudad: "Torrevieja", sala: "Low Festival" },
  { fecha: "2026-08-08", ciudad: "Barbate", sala: "La Movida Sound" },
  { fecha: "2026-08-22", ciudad: "Caravia (Asturias)", sala: "Playa Madre" },
  { fecha: "2026-09-03", ciudad: "Málaga", sala: "Fábrica Victoria" },
  { fecha: "2026-09-05", ciudad: "Benavente", sala: "Benafest" },
  { fecha: "2026-09-18", ciudad: "Lugo", sala: "Caudal Fest" },
  { fecha: "2026-09-20", ciudad: "Majadahonda", sala: "Fiestas de Majadahonda" },
  { fecha: "2026-10-12", ciudad: "Leganés", sala: "Fiestas de Leganés" },
  { fecha: "2026-10-15", ciudad: "Barcelona", sala: "Apolo" },
  { fecha: "2026-10-23", ciudad: "Almería", sala: "Berlín Social Club" },
  { fecha: "2026-10-24", ciudad: "Marbella", sala: "Marbepop" },
  { fecha: "2026-11-06", ciudad: "Sevilla", sala: "Malandar" },
  { fecha: "2026-11-13", ciudad: "Toledo", sala: "Círculo de Arte" },
  { fecha: "2026-11-19", ciudad: "Bilbao", sala: "Stage Live" },
  { fecha: "2026-11-28", ciudad: "Burgos", sala: "Andén 56" },
]

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"]

/** "2027-02-28" → Date a medianoche local (no UTC, que en España es el día antes). */
export function fechaLocal(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number)
  return new Date(y, m - 1, d)
}

/** "2027-02-28" → "28 feb 2027" */
export function formatFecha(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number)
  return `${d} ${MESES[m - 1]} ${y}`
}

export function ordenarPorFecha(conciertos: Concierto[]): Concierto[] {
  return [...conciertos].sort((a, b) => a.fecha.localeCompare(b.fecha))
}

/** Los que aún no han pasado (el mismo día del bolo cuenta como próximo). */
export function proximos(conciertos: Concierto[], hoy: Date = new Date()): Concierto[] {
  const inicioHoy = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate())
  return ordenarPorFecha(conciertos).filter((c) => fechaLocal(c.fecha) >= inicioHoy)
}

/** El próximo concierto con cartel: se anuncia en la ventana y en una notificación al entrar. */
export function conciertoDestacado(hoy: Date = new Date()): Concierto | undefined {
  return proximos(PROXIMOS_CONCIERTOS, hoy).find((c) => c.cartel)
}
