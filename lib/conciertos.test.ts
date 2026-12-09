import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, it, expect } from "vitest"
import { GIRA_DE_NADIE, PROXIMOS_CONCIERTOS, conciertoDestacado, fechaLocal, formatFecha, ordenarPorFecha, proximos } from "./conciertos"

const ISO = /^\d{4}-\d{2}-\d{2}$/

describe("GIRA_DE_NADIE", () => {
  it("tiene fechas ISO válidas", () => {
    for (const c of GIRA_DE_NADIE) {
      expect(c.fecha).toMatch(ISO)
      expect(formatFecha(c.fecha)).not.toContain("undefined")
    }
  })

  it("ya está en orden cronológico", () => {
    expect(GIRA_DE_NADIE).toEqual(ordenarPorFecha(GIRA_DE_NADIE))
  })

  it("ningún bolo de la gira cuenta como próximo", () => {
    // El día después del último bolo, la gira entera es pasado
    const ultimo = fechaLocal(GIRA_DE_NADIE[GIRA_DE_NADIE.length - 1].fecha)
    const diaSiguiente = new Date(ultimo.getFullYear(), ultimo.getMonth(), ultimo.getDate() + 1)
    expect(proximos(GIRA_DE_NADIE, diaSiguiente)).toEqual([])
  })

  it("no se cuela ningún concierto nuevo en la gira", () => {
    const finGira = GIRA_DE_NADIE[GIRA_DE_NADIE.length - 1].fecha
    for (const c of PROXIMOS_CONCIERTOS) expect(c.fecha > finGira).toBe(true)
  })
})

describe("proximos", () => {
  it("el mismo día del bolo sigue contando como próximo", () => {
    const c = { fecha: "2027-02-28", ciudad: "Madrid", sala: "La Riviera" }
    expect(proximos([c], new Date(2027, 1, 28, 23, 0))).toEqual([c])
    expect(proximos([c], new Date(2027, 2, 1, 0, 1))).toEqual([])
  })
})

describe("formatFecha", () => {
  it("formatea en corto con año", () => {
    expect(formatFecha("2027-02-28")).toBe("28 feb 2027")
    expect(formatFecha("2026-01-30")).toBe("30 ene 2026")
  })
})

describe("conciertoDestacado", () => {
  it("es un concierto próximo con cartel", () => {
    expect(conciertoDestacado(new Date(2026, 11, 9))?.cartel).toBeTruthy()
  })

  it("cuando pasa el concierto del cartel no queda nada destacado", () => {
    expect(conciertoDestacado(new Date(2027, 2, 1))).toBeUndefined()
  })
})

// La Edge Function de Nadie no puede importar del repo y lleva su copia de los
// conciertos: si se cambian aquí y no allí, Nadie da fechas que no son.
describe("copia de los conciertos en nadie-processor", () => {
  const edge = readFileSync(join(__dirname, "../supabase/functions/nadie-processor/index.ts"), "utf8")

  it("tiene la gira de Nadie entera y nada más", () => {
    for (const c of GIRA_DE_NADIE) {
      expect(edge).toContain(`fecha: "${c.fecha}", ciudad: "${c.ciudad}", sala: "${c.sala}"`)
    }
    const bloque = edge.slice(edge.indexOf("const GIRA_DE_NADIE"), edge.indexOf("const MESES"))
    expect(bloque.match(/fecha: "/g)).toHaveLength(GIRA_DE_NADIE.length)
  })

  it("tiene los próximos conciertos con su enlace", () => {
    for (const c of PROXIMOS_CONCIERTOS) {
      expect(edge).toContain(`fecha: "${c.fecha}"`)
      expect(edge).toContain(`sala: "${c.sala}"`)
      if (c.link) expect(edge).toContain(c.link)
    }
  })
})
