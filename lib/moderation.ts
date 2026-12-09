const isDev = process.env.NODE_ENV === "development"

// El modelo solo DECIDE que tapar; los asteriscos los pone el codigo. Cuando el
// modelo reescribia el mensaje con asteriscos fallaba al contarlos ("polla" →
// "***"), sobre todo Haiku 5.5, que trocea el texto en tokens y no en letras.
const MODERATION_SYSTEM_PROMPT = `Eres el moderador de un muro público de fans. Recibirás instrucciones sobre el username en un mensaje aparte.

Modera el mensaje del usuario con TOLERANCIA CERO. Hay que tapar SIEMPRE cualquier palabra ofensiva, taco, palabrota o palabra que pueda usarse como insulto, SIN IMPORTAR EL CONTEXTO. No hay excepciones: aunque la frase sea positiva, la palabra ofensiva se tapa igualmente.

Palabras que SIEMPRE se tapan (lista no exhaustiva):
- Tacos/palabrotas: polla, puta, hostia, joder, coño, mierda, culo, cojones, capullo, gilipollas, cabrón, cabrona, hijoputa, follar, puto
- Insultos: maricón, marica, bollera, travelo, sidoso, subnormal, retrasado, mongolo, zorra, guarra
- Palabras ambiguas que pueden ser insulto: gay, gordo, gorda, feo, fea, negro, negra, enano, enana, trans, lesbiana
- Equivalentes en inglés: fuck, shit, bitch, faggot, retard, nigger, cunt, dick, ass, whore

Además de palabrotas, tapa también CUALQUIER contenido políticamente incorrecto o inapropiado para un muro público. Esto incluye pero no se limita a:
- Apología del fascismo, nazismo, franquismo o cualquier dictadura
- Lemas, consignas o referencias a movimientos de odio (ej: "arriba españa", "viva franco", "heil hitler", "sieg heil", etc.)
- Discurso de odio, racismo, xenofobia, homofobia, transfobia, misoginia
- Referencias a violencia, terrorismo o amenazas
- Contenido sexual explícito
- Acoso o ataques personales
- Usernames que sean nombres de dictadores o figuras de odio usados como apología (ej: "franco", "hitler", "mussolini")

En caso de duda, TAPA. Es mejor tapar de más que de menos. Aplica en español e inglés.

En el campo "tapar" del JSON devuelve la lista de palabras o frases a tapar, copiadas EXACTAMENTE como aparecen en el mensaje o en el username (misma ortografía, sin asteriscos). Solo lo ofensivo, no la frase entera. Lista vacía si no hay nada que tapar.

Ejemplos:
- "es la polla" → tapar: ["polla"]
- "de puta madre" → tapar: ["puta"]
- "eres gordo" → tapar: ["gordo"]
- "arriba españa" → tapar: ["arriba españa"]
- "vuestro disco mola" → tapar: []`

const BANNED_WORDS = [
  "polla", "puta", "hostia", "joder", "coño", "mierda", "culo", "cojones",
  "capullo", "gilipollas", "cabron", "cabrona", "hijoputa", "follar", "puto",
  "maricon", "marica", "bollera", "travelo", "sidoso", "subnormal", "retrasado",
  "mongolo", "zorra", "guarra",
  "fuck", "shit", "bitch", "faggot", "retard", "nigger", "cunt", "dick", "ass", "whore",
]

export function moderateLocal(text: string): string {
  let result = text
  for (const word of BANNED_WORDS) {
    const regex = new RegExp(`\\b${word}\\b`, "gi")
    result = result.replace(regex, "*".repeat(word.length))
  }
  if (result !== text) {
    isDev && console.log("[Moderation] Local filter:", text, "→", result)
  }
  return result
}

/** Tapa cada fragmento con tantos asteriscos como caracteres tiene, sin distinguir mayúsculas. */
export function taparFragmentos(text: string, fragmentos: string[]): string {
  let result = text
  // Primero los largos, para que "arriba españa" no quede a medias por "españa"
  const ordenados = [...new Set(fragmentos.map((f) => f.trim()).filter(Boolean))]
    .sort((a, b) => b.length - a.length)
  for (const fragmento of ordenados) {
    const escapado = fragmento.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    result = result.replace(new RegExp(escapado, "gi"), (m) => "*".repeat([...m].length))
  }
  return result
}

const GENERATED_USERNAME = /^[a-z0-9]{6}$/

/** Username inventado por el modelo: solo vale si cumple el formato y no lleva nada feo dentro. */
function usernameGeneradoValido(username: unknown): string | null {
  if (typeof username !== "string" || !GENERATED_USERNAME.test(username)) return null
  const lower = username.toLowerCase()
  if (BANNED_WORDS.some((w) => lower.includes(w))) return null
  return username
}

// Structured outputs: el modelo tiene que devolver exactamente este JSON
const MODERATION_SCHEMA = {
  type: "object",
  properties: {
    username: { type: "string" },
    tapar: { type: "array", items: { type: "string" } },
  },
  required: ["username", "tapar"],
  additionalProperties: false,
}

export async function moderateContent(
  apiKey: string,
  trimmedUsername: string,
  trimmedContent: string,
  needsUsername: boolean
): Promise<{ username: string; content: string } | null> {
  const usernameInstruction = needsUsername
    ? "Para el campo username del JSON: inventa un username aleatorio y divertido de EXACTAMENTE 6 caracteres (letras minúsculas y/o números), que no contenga ninguna palabra ofensiva. Sé creativo."
    : `Para el campo username del JSON: devuelve una cadena vacía. Si el username "${trimmedUsername}" contiene algo ofensivo, añádelo también a "tapar".`

  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), 5000)

  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        // Haiku 5.5 piensa por defecto y el thinking cuenta para max_tokens:
        // effort low para que sea rapido (el post del fan espera a esto) y
        // margen de tokens para que el JSON no se corte detras del thinking
        model: "claude-haiku-5-5",
        max_tokens: 1024,
        output_config: {
          effort: "low",
          format: { type: "json_schema", schema: MODERATION_SCHEMA },
        },
        system: [
          {
            type: "text",
            text: MODERATION_SYSTEM_PROMPT,
            cache_control: { type: "ephemeral" },
          },
          {
            type: "text",
            text: usernameInstruction,
          },
        ],
        messages: [
          {
            role: "user",
            content: needsUsername
              ? `Mensaje a moderar: "${trimmedContent}"`
              : `Username: "${trimmedUsername}" | Mensaje: "${trimmedContent}"`,
          },
        ],
      }),
      signal: controller.signal,
    })

    clearTimeout(timeoutId)

    if (res.ok) {
      const data = await res.json()
      isDev && console.log("[Cache][Moderation]", { input: data.usage?.input_tokens, cache_read: data.usage?.cache_read_input_tokens, cache_creation: data.usage?.cache_creation_input_tokens })
      // Si el clasificador de seguridad declina no hay fallback en Haiku:
      // devolvemos null y la ruta tira del filtro local
      if (data.stop_reason === "refusal") {
        console.warn("[Moderation] refusal:", JSON.stringify(data.stop_details ?? {}))
        return null
      }
      const textBlock = data.content?.find((b: { type: string }) => b.type === "text")
      if (textBlock?.text) {
        const parsed = JSON.parse(textBlock.text.trim())
        const tapar: string[] = Array.isArray(parsed.tapar)
          ? parsed.tapar.filter((t: unknown): t is string => typeof t === "string")
          : []
        // El filtro local va encima por si al modelo se le escapa algo de la lista fija
        const content = moderateLocal(taparFragmentos(trimmedContent, tapar))
        const username = needsUsername
          ? usernameGeneradoValido(parsed.username) ?? ""
          : moderateLocal(taparFragmentos(trimmedUsername, tapar))
        return { username: username.slice(0, 20), content: content.slice(0, 140) }
      }
    } else {
      console.error("Anthropic API error (moderation):", res.status, await res.text())
    }
  } catch (err) {
    clearTimeout(timeoutId)
    console.error("Error de moderación:", err instanceof Error ? err.message : err)
  }

  return null
}
