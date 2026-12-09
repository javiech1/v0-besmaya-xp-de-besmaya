import { describe, it, expect } from "vitest"
import { taparFragmentos } from "./moderation"

describe("taparFragmentos", () => {
  it("pone tantos asteriscos como letras", () => {
    expect(taparFragmentos("es la polla", ["polla"])).toBe("es la *****")
    expect(taparFragmentos("eres feo", ["feo"])).toBe("eres ***")
  })

  it("no distingue mayúsculas y tapa todas las veces que sale", () => {
    expect(taparFragmentos("Joder, joder", ["joder"])).toBe("*****, *****")
  })

  it("cuenta bien las letras con tilde y la ñ", () => {
    expect(taparFragmentos("arriba España", ["arriba españa"])).toBe("*************")
    expect(taparFragmentos("vaya cabrón", ["cabrón"])).toBe("vaya ******")
  })

  it("tapa primero las frases largas", () => {
    expect(taparFragmentos("arriba españa", ["españa", "arriba españa"])).toBe("*************")
  })

  it("trata los fragmentos como texto, no como regex", () => {
    expect(taparFragmentos("a.b axb", ["a.b"])).toBe("*** axb")
  })

  it("ignora fragmentos vacíos o que no están", () => {
    expect(taparFragmentos("vuestro disco mola", ["", "  ", "polla"])).toBe("vuestro disco mola")
  })
})
